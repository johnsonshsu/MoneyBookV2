// Airtable 存取模組：所有 Airtable API 呼叫都集中在這裡
// 不直接讀 localStorage、不直接使用全域 fetch，由呼叫端提供 token、baseId 與 fetch

const API_ROOT = 'https://api.airtable.com/v0';
const ENTRY_NOT_FOUND = '找不到這筆收支紀錄';

// Airtable 錯誤：kind 為錯誤種類，message 為可直接顯示給使用者的訊息（不含 Token）
export class AirtableError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'AirtableError';
    this.kind = kind;
    this.status = status;
  }
}

// 依 HTTP 狀態碼建立錯誤；notFoundMessage 為 404 時顯示的訊息
function toError(status, notFoundMessage = '找不到資料') {
  if (status === 404) return new AirtableError('notFound', notFoundMessage, status);
  if (status === 429) return new AirtableError('rateLimit', '操作太頻繁，請 30 秒後再試', status);
  if (status === 401 || status === 403) return new AirtableError('auth', 'Token 無效或權限不足', status);
  if (status === 422) return new AirtableError('invalid', '資料格式錯誤，詳細內容請見 console', status);
  return new AirtableError('unknown', `Airtable 回應錯誤（${status}）`, status);
}

// 讀取錯誤回應中的 Airtable 訊息；回應不是 JSON 時回傳 null
async function readErrorBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

// 建立 Airtable 存取物件
export function createAirtable({ token, baseId, fetch, logger = console }) {
  // 送出請求並解析 JSON；body 會轉成 JSON 送出
  // notFoundMessage：404 時顯示的訊息
  // forbiddenMeansNotFound：讀取單筆記錄時，把 403 INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND 視為找不到
  async function request(path, { params, method = 'GET', body, notFoundMessage, forbiddenMeansNotFound = false } = {}) {
    // 依 docs/Airtable.md，參數（含 filterByFormula 公式）一律以 encodeURIComponent 編碼
    const query = params
      ? [...params].map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')
      : '';
    const url = `${API_ROOT}/${baseId}/${path}${query ? `?${query}` : ''}`;
    const headers = { Authorization: `Bearer ${token}` };
    const options = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(url, options);
    } catch {
      throw new AirtableError('network', '無法連線到 Airtable，請檢查網路');
    }
    if (!response.ok) {
      // Airtable 對格式正確但不存在的記錄 ID 回傳 403 INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND（2026-12-01 實測）
      // 只有讀取單筆時才視為找不到；更新、刪除時的 403 較可能是 Token 權限不足（例如唯讀），仍視為 Token 錯誤
      if (response.status === 403 && forbiddenMeansNotFound) {
        const errorBody = await readErrorBody(response);
        if (errorBody?.error?.type === 'INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND') {
          throw new AirtableError('notFound', notFoundMessage, response.status);
        }
      }
      if (response.status === 422) {
        const body = await readErrorBody(response);
        const detail = body?.error;
        const text = `${detail?.type ?? ''} ${detail?.message ?? JSON.stringify(body)}`;
        // 輸出前遮蔽 Token，避免 console 中出現 Token
        logger.error('Airtable 422：', token ? text.replaceAll(token, '***') : text);
      }
      throw toError(response.status, notFoundMessage);
    }
    return response.json();
  }

  // 讀取資料表的所有記錄：回應帶 offset 時繼續讀取，直到沒有 offset
  async function listAll(table, params) {
    const records = [];
    let offset;
    do {
      const pageParams = new URLSearchParams(params);
      if (offset) pageParams.set('offset', offset);
      const body = await request(table, { params: pageParams });
      records.push(...body.records);
      offset = body.offset;
    } while (offset);
    return records;
  }

  // 讀取所有分類，依 SortOrder 由小到大
  async function listCategories() {
    const params = new URLSearchParams();
    params.set('sort[0][field]', 'SortOrder');
    params.set('sort[0][direction]', 'asc');
    const records = await listAll('Categories', params);
    return records.map(toCategory);
  }

  // 讀取收支紀錄，依發生日期、建立時間由新到舊
  // month：只讀該月份（YYYY-MM）；limit：最多讀幾筆
  async function listEntries({ month, limit } = {}) {
    const params = new URLSearchParams();
    if (month) params.set('filterByFormula', `DATETIME_FORMAT({Date}, 'YYYY-MM') = '${month}'`);
    if (limit) params.set('maxRecords', String(limit));
    params.set('sort[0][field]', 'Date');
    params.set('sort[0][direction]', 'desc');
    params.set('sort[1][field]', 'CreatedAt');
    params.set('sort[1][direction]', 'desc');
    const records = await listAll('Entries', params);
    return records.map(toEntry);
  }

  // 以記錄 ID 讀取一筆收支紀錄
  async function getEntry(id) {
    const record = await request(entryPath(id), { notFoundMessage: ENTRY_NOT_FOUND, forbiddenMeansNotFound: true });
    return toEntry(record);
  }

  // 新增一筆收支紀錄，回傳 Airtable 建立後的收支紀錄
  async function createEntry(entry) {
    const body = await request('Entries', {
      method: 'POST',
      body: { records: [{ fields: toEntryFields(entry) }] },
    });
    return toEntry(body.records[0]);
  }

  // 更新一筆收支紀錄；changes 只含有變更的欄位，以 PATCH 送出
  async function updateEntry(id, changes) {
    const record = await request(entryPath(id), {
      method: 'PATCH',
      body: { fields: toChangedEntryFields(changes) },
      notFoundMessage: ENTRY_NOT_FOUND,
    });
    return toEntry(record);
  }

  // 永久刪除一筆收支紀錄
  async function deleteEntry(id) {
    await request(entryPath(id), { method: 'DELETE', notFoundMessage: ENTRY_NOT_FOUND });
  }

  return { listCategories, listEntries, getEntry, createEntry, updateEntry, deleteEntry };
}

// 單筆收支紀錄的 API 路徑
function entryPath(id) {
  return `Entries/${encodeURIComponent(id)}`;
}

// 收支紀錄的部分欄位轉為 Airtable 欄位（更新時使用）：只轉換傳入的欄位
// 付款方式、備註沒有值時送 null，讓 Airtable 清空該欄位
function toChangedEntryFields(changes) {
  const fields = {};
  if ('date' in changes) fields.Date = changes.date;
  if ('type' in changes) fields.Type = changes.type;
  if ('amount' in changes) fields.Amount = changes.amount;
  if ('categoryId' in changes) fields.Category = [changes.categoryId];
  if ('paymentMethod' in changes) fields.PaymentMethod = changes.paymentMethod || null;
  if ('note' in changes) fields.Note = changes.note || null;
  return fields;
}

// 收支紀錄領域物件轉為 Airtable 欄位；Category 只送一個分類 ID，空的選填欄位不送
// 付款方式只用於支出，收入一律不送
function toEntryFields(entry) {
  const fields = {
    Date: entry.date,
    Type: entry.type,
    Amount: entry.amount,
    Category: [entry.categoryId],
  };
  if (entry.paymentMethod && entry.type === 'Expense') fields.PaymentMethod = entry.paymentMethod;
  if (entry.note) fields.Note = entry.note;
  return fields;
}

// Airtable 記錄轉為收支紀錄領域物件；Category 只取第一個分類
function toEntry(record) {
  const fields = record.fields;
  return {
    id: record.id,
    date: fields.Date ?? '',
    type: fields.Type,
    amount: fields.Amount ?? 0,
    categoryId: fields.Category?.[0] ?? '',
    paymentMethod: fields.PaymentMethod ?? null,
    note: fields.Note ?? '',
    createdAt: fields.CreatedAt ?? record.createdTime,
  };
}

// Airtable 記錄轉為分類領域物件
function toCategory(record) {
  const fields = record.fields;
  return {
    id: record.id,
    name: fields.Name ?? '',
    type: fields.Type,
    sortOrder: fields.SortOrder ?? 0,
    isActive: fields.IsActive === true,
  };
}
