// Airtable 存取模組的測試：以假的 fetch 驗證對外行為
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAirtable, AirtableError } from '../js/airtable.js';

// 測試用假值：刻意不以 pat／app 開頭，避免被部署前的 Token 搜尋誤判
const TOKEN = 'fake-token-for-tests-only';
const BASE_ID = 'fake-base-id';

// 建立假的 fetch：依序回傳指定的回應，並記錄每次請求
function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const next = responses.shift();
    if (!next) throw new Error('沒有更多預設回應');
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => next.body,
    };
  };
  fn.calls = calls;
  return fn;
}

test('listCategories 以 Token 呼叫 Categories 表，並回傳分類領域物件', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        records: [
          { id: 'recA', fields: { Name: '餐飲', Type: 'Expense', SortOrder: 1, IsActive: true } },
          { id: 'recB', fields: { Name: '薪資', Type: 'Income', SortOrder: 1 } },
        ],
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const categories = await airtable.listCategories();

  assert.deepEqual(categories, [
    { id: 'recA', name: '餐飲', type: 'Expense', sortOrder: 1, isActive: true },
    { id: 'recB', name: '薪資', type: 'Income', sortOrder: 1, isActive: false },
  ]);
  assert.equal(fetch.calls.length, 1);
  assert.ok(fetch.calls[0].url.startsWith(`https://api.airtable.com/v0/${BASE_ID}/Categories`));
  assert.equal(fetch.calls[0].options.headers.Authorization, `Bearer ${TOKEN}`);
});

test('listCategories 回應帶 offset 時繼續讀取，並合併所有分頁', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        records: [{ id: 'recA', fields: { Name: '餐飲', Type: 'Expense', SortOrder: 1, IsActive: true } }],
        offset: 'itrPAGE2',
      },
    },
    {
      status: 200,
      body: {
        records: [{ id: 'recB', fields: { Name: '交通', Type: 'Expense', SortOrder: 2, IsActive: true } }],
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const categories = await airtable.listCategories();

  assert.deepEqual(categories.map((c) => c.id), ['recA', 'recB']);
  assert.equal(fetch.calls.length, 2);
  assert.equal(new URL(fetch.calls[0].url).searchParams.get('offset'), null);
  assert.equal(new URL(fetch.calls[1].url).searchParams.get('offset'), 'itrPAGE2');
});

test('listCategories 請 Airtable 依 SortOrder 由小到大排序', async () => {
  const fetch = fakeFetch([{ status: 200, body: { records: [] } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await airtable.listCategories();

  const params = new URL(fetch.calls[0].url).searchParams;
  assert.equal(params.get('sort[0][field]'), 'SortOrder');
  assert.equal(params.get('sort[0][direction]'), 'asc');
});

test('createEntry 以 POST 新增一筆收支紀錄，Category 只送一個分類 ID，且不使用 typecast', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        records: [
          {
            id: 'recNEW',
            createdTime: '2026-11-26T06:00:00.000Z',
            fields: {
              Date: '2026-11-26', Type: 'Expense', Amount: 150, Category: ['recFood'],
              PaymentMethod: '現金', Note: '午餐', CreatedAt: '2026-11-26T06:00:00.000Z',
            },
          },
        ],
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const created = await airtable.createEntry({
    date: '2026-11-26', type: 'Expense', amount: 150, categoryId: 'recFood', paymentMethod: '現金', note: '午餐',
  });

  const call = fetch.calls[0];
  assert.equal(call.url, `https://api.airtable.com/v0/${BASE_ID}/Entries`);
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.headers['Content-Type'], 'application/json');
  assert.equal(call.options.headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(JSON.parse(call.options.body), {
    records: [
      { fields: { Date: '2026-11-26', Type: 'Expense', Amount: 150, Category: ['recFood'], PaymentMethod: '現金', Note: '午餐' } },
    ],
  });
  assert.deepEqual(created, {
    id: 'recNEW', date: '2026-11-26', type: 'Expense', amount: 150, categoryId: 'recFood',
    paymentMethod: '現金', note: '午餐', createdAt: '2026-11-26T06:00:00.000Z',
  });
});

test('createEntry 新增收入時不送 PaymentMethod，備註空白時不送 Note', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        records: [
          {
            id: 'recINC', createdTime: '2026-11-26T07:00:00.000Z',
            fields: { Date: '2026-11-05', Type: 'Income', Amount: 50000, Category: ['recSalary'], CreatedAt: '2026-11-26T07:00:00.000Z' },
          },
        ],
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const created = await airtable.createEntry({
    date: '2026-11-05', type: 'Income', amount: 50000, categoryId: 'recSalary', paymentMethod: '現金', note: '',
  });

  assert.deepEqual(JSON.parse(fetch.calls[0].options.body).records[0].fields, {
    Date: '2026-11-05', Type: 'Income', Amount: 50000, Category: ['recSalary'],
  });
  assert.equal(created.paymentMethod, null);
  assert.equal(created.note, '');
});

test('listEntries 依月份篩選，公式經過編碼，並依發生日期、建立時間由新到舊排序', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        records: [
          {
            id: 'recA', createdTime: '2026-11-26T08:00:00.000Z',
            fields: {
              Date: '2026-11-26', Type: 'Expense', Amount: 150, Category: ['recFood', 'recExtra'],
              PaymentMethod: '現金', Note: '午餐', CreatedAt: '2026-11-26T08:00:00.000Z',
            },
          },
        ],
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const entries = await airtable.listEntries({ month: '2026-11' });

  const url = fetch.calls[0].url;
  assert.ok(url.startsWith(`https://api.airtable.com/v0/${BASE_ID}/Entries?`));
  // docs/Airtable.md：公式先用 encodeURIComponent 編碼（大括號與空白會被編碼）
  assert.ok(url.includes(encodeURIComponent("DATETIME_FORMAT({Date}, 'YYYY-MM') = '2026-11'")));
  assert.ok(!/[{} ]/.test(url), '網址中不可出現未編碼的大括號或空白');
  const params = new URL(url).searchParams;
  assert.equal(params.get('filterByFormula'), "DATETIME_FORMAT({Date}, 'YYYY-MM') = '2026-11'");
  assert.equal(params.get('sort[0][field]'), 'Date');
  assert.equal(params.get('sort[0][direction]'), 'desc');
  assert.equal(params.get('sort[1][field]'), 'CreatedAt');
  assert.equal(params.get('sort[1][direction]'), 'desc');
  assert.equal(params.get('maxRecords'), null);
  assert.deepEqual(entries, [
    {
      id: 'recA', date: '2026-11-26', type: 'Expense', amount: 150, categoryId: 'recFood',
      paymentMethod: '現金', note: '午餐', createdAt: '2026-11-26T08:00:00.000Z',
    },
  ]);
});

test('listEntries 指定筆數上限時帶 maxRecords，且不篩選月份', async () => {
  const fetch = fakeFetch([{ status: 200, body: { records: [] } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await airtable.listEntries({ limit: 10 });

  const params = new URL(fetch.calls[0].url).searchParams;
  assert.equal(params.get('maxRecords'), '10');
  assert.equal(params.get('filterByFormula'), null);
  assert.equal(params.get('sort[0][field]'), 'Date');
});

test('getEntry 以記錄 ID 讀取一筆收支紀錄', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        id: 'recA', createdTime: '2026-11-26T07:55:07.000Z',
        fields: { Date: '2026-11-26', Type: 'Expense', Amount: 30, Category: ['recTraffic'], Note: '測試資料', CreatedAt: '2026-11-26T07:55:07.000Z' },
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const entry = await airtable.getEntry('recA');

  assert.equal(fetch.calls[0].url, `https://api.airtable.com/v0/${BASE_ID}/Entries/recA`);
  assert.equal(fetch.calls[0].options.method, 'GET');
  assert.deepEqual(entry, {
    id: 'recA', date: '2026-11-26', type: 'Expense', amount: 30, categoryId: 'recTraffic',
    paymentMethod: null, note: '測試資料', createdAt: '2026-11-26T07:55:07.000Z',
  });
});

test('getEntry 找不到收支紀錄（404）時拋出「找不到」錯誤', async () => {
  const fetch = fakeFetch([{ status: 404, body: { error: { type: 'NOT_FOUND' } } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.getEntry('recMissing'), (error) => {
    assert.equal(error.kind, 'notFound');
    assert.equal(error.message, '找不到這筆收支紀錄');
    return true;
  });
});

test('updateEntry 以 PATCH 只送出有變更的欄位，清空的付款方式與備註送 null，且不使用 typecast', async () => {
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        id: 'recA', createdTime: '2026-11-26T07:55:07.000Z',
        fields: { Date: '2026-11-26', Type: 'Income', Amount: 35, Category: ['recSalary'], CreatedAt: '2026-11-26T07:55:07.000Z' },
      },
    },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  const updated = await airtable.updateEntry('recA', {
    type: 'Income', amount: 35, categoryId: 'recSalary', paymentMethod: null, note: '',
  });

  const call = fetch.calls[0];
  assert.equal(call.url, `https://api.airtable.com/v0/${BASE_ID}/Entries/recA`);
  assert.equal(call.options.method, 'PATCH');
  assert.deepEqual(JSON.parse(call.options.body), {
    fields: { Type: 'Income', Amount: 35, Category: ['recSalary'], PaymentMethod: null, Note: null },
  });
  assert.equal(updated.type, 'Income');
  assert.equal(updated.amount, 35);
});

test('updateEntry 只改日期時只送 Date', async () => {
  const fetch = fakeFetch([
    { status: 200, body: { id: 'recA', createdTime: '2026-11-26T00:00:00.000Z', fields: { Date: '2026-11-20' } } },
  ]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await airtable.updateEntry('recA', { date: '2026-11-20' });

  assert.deepEqual(JSON.parse(fetch.calls[0].options.body), { fields: { Date: '2026-11-20' } });
});

test('deleteEntry 以 DELETE 刪除指定的收支紀錄', async () => {
  const fetch = fakeFetch([{ status: 200, body: { id: 'recA', deleted: true } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await airtable.deleteEntry('recA');

  assert.equal(fetch.calls[0].url, `https://api.airtable.com/v0/${BASE_ID}/Entries/recA`);
  assert.equal(fetch.calls[0].options.method, 'DELETE');
  assert.equal(fetch.calls[0].options.body, undefined);
});

// Airtable 對「格式正確但不存在」的記錄 ID 回傳 403 INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND（2026-12-01 實測）
test('getEntry 遇到 403 INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND 時視為找不到收支紀錄', async () => {
  const fetch = fakeFetch([{ status: 403, body: { error: { type: 'INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND' } } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.getEntry('recDeleted0000000'), (error) => {
    assert.equal(error.kind, 'notFound');
    assert.equal(error.message, '找不到這筆收支紀錄');
    return true;
  });
});

test('updateEntry、deleteEntry 遇到 403 時仍視為 Token 無效（可能是唯讀 Token）', async () => {
  for (const call of [
    (airtable) => airtable.updateEntry('recA', { amount: 1 }),
    (airtable) => airtable.deleteEntry('recA'),
  ]) {
    const fetch = fakeFetch([{ status: 403, body: { error: { type: 'INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND' } } }]);
    const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

    await assert.rejects(call(airtable), (error) => {
      assert.equal(error.kind, 'auth');
      return true;
    });
  }
});

test('讀取整張資料表時，403 仍視為 Token 無效', async () => {
  const fetch = fakeFetch([{ status: 403, body: { error: { type: 'INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND' } } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.listCategories(), (error) => {
    assert.equal(error.kind, 'auth');
    return true;
  });
});

test('429 時拋出「太頻繁」錯誤', async () => {
  const fetch = fakeFetch([{ status: 429, body: { errors: [{ message: 'rate limited' }] } }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.listCategories(), (error) => {
    assert.ok(error instanceof AirtableError);
    assert.equal(error.kind, 'rateLimit');
    assert.equal(error.message, '操作太頻繁，請 30 秒後再試');
    return true;
  });
});

for (const status of [401, 403]) {
  test(`${status} 時拋出「Token 無效」錯誤`, async () => {
    const fetch = fakeFetch([{ status, body: { error: { type: 'AUTHENTICATION_REQUIRED' } } }]);
    const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

    await assert.rejects(airtable.listCategories(), (error) => {
      assert.equal(error.kind, 'auth');
      assert.equal(error.message, 'Token 無效或權限不足');
      return true;
    });
  });
}

test('422 時拋出「資料格式錯誤」，並把 Airtable 的錯誤訊息輸出到 console', async () => {
  const fetch = fakeFetch([
    { status: 422, body: { error: { type: 'INVALID_VALUE_FOR_COLUMN', message: 'Field "Amount" cannot accept the provided value' } } },
  ]);
  const logged = [];
  const logger = { error: (...args) => logged.push(args.join(' ')) };
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch, logger });

  await assert.rejects(airtable.listCategories(), (error) => {
    assert.equal(error.kind, 'invalid');
    assert.equal(error.message, '資料格式錯誤，詳細內容請見 console');
    return true;
  });
  assert.equal(logged.length, 1);
  assert.match(logged[0], /Field "Amount" cannot accept the provided value/);
});

test('其他狀態碼拋出一般錯誤', async () => {
  const fetch = fakeFetch([{ status: 503, body: {} }]);
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.listCategories(), (error) => {
    assert.equal(error.kind, 'unknown');
    assert.equal(error.status, 503);
    return true;
  });
});

test('無法連線時拋出「網路」錯誤', async () => {
  const fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch });

  await assert.rejects(airtable.listCategories(), (error) => {
    assert.equal(error.kind, 'network');
    assert.equal(error.message, '無法連線到 Airtable，請檢查網路');
    return true;
  });
});

test('任何錯誤的內容與 console 輸出都不含 Token，即使底層錯誤帶有請求內容', async () => {
  // 假 fetch 刻意在回應與例外中夾帶請求的 Authorization 標頭，模擬最糟的情況
  const echoingFetch = (status) => async (url, options) => ({
    ok: false,
    status,
    json: async () => ({ error: { type: 'X', message: `echo ${options.headers.Authorization}` } }),
  });
  const throwingFetch = async (url, options) => {
    throw new TypeError(`Failed to fetch with ${options.headers.Authorization}`);
  };
  const cases = [401, 403, 422, 429, 500].map((status) => [status, echoingFetch(status)]);
  cases.push(['network', throwingFetch]);

  for (const [label, fetch] of cases) {
    const logged = [];
    const logger = { error: (...args) => logged.push(args.join(' ')) };
    const airtable = createAirtable({ token: TOKEN, baseId: BASE_ID, fetch, logger });

    const error = await airtable.listCategories().catch((e) => e);

    const exposed = [error.message, JSON.stringify(error), String(error), ...logged].join('\n');
    assert.ok(!exposed.includes(TOKEN), `${label} 的錯誤洩漏了 Token`);
  }
});
