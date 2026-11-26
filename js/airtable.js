// Airtable 存取模組：所有 Airtable API 呼叫都集中在這裡
// 不直接讀 localStorage、不直接使用全域 fetch，由呼叫端提供 token、baseId 與 fetch

const API_ROOT = 'https://api.airtable.com/v0';

// Airtable 錯誤：kind 為錯誤種類，message 為可直接顯示給使用者的訊息（不含 Token）
export class AirtableError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'AirtableError';
    this.kind = kind;
    this.status = status;
  }
}

// 依 HTTP 狀態碼建立錯誤
function toError(status) {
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
  async function request(path, { params, method = 'GET', body } = {}) {
    const query = params ? params.toString() : '';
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
      if (response.status === 422) {
        const body = await readErrorBody(response);
        const detail = body?.error;
        const text = `${detail?.type ?? ''} ${detail?.message ?? JSON.stringify(body)}`;
        // 輸出前遮蔽 Token，避免 console 中出現 Token
        logger.error('Airtable 422：', token ? text.replaceAll(token, '***') : text);
      }
      throw toError(response.status);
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

  // 新增一筆收支紀錄，回傳 Airtable 建立後的收支紀錄
  async function createEntry(entry) {
    const body = await request('Entries', {
      method: 'POST',
      body: { records: [{ fields: toEntryFields(entry) }] },
    });
    return toEntry(body.records[0]);
  }

  return { listCategories, createEntry };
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
