// 收支規則模組：純函式，不碰 DOM、不碰網路、不讀系統時間

// 類型代碼
export const EXPENSE = 'Expense';
export const INCOME = 'Income';

// 付款方式固定清單，順序依 PRD；只用於支出
export const PAYMENT_METHODS = ['現金', '信用卡', '行動支付', '轉帳', '悠遊卡'];

// 把分類依類型分成支出與收入兩組，保留原本的排序
export function groupCategoriesByType(categories) {
  const groups = { [EXPENSE]: [], [INCOME]: [] };
  for (const category of categories) {
    groups[category.type]?.push(category);
  }
  return groups;
}

// 驗證收支紀錄草稿；回傳 { 欄位名稱: 錯誤訊息 }，沒有錯誤時為空物件
// today 為 YYYY-MM-DD，由呼叫端傳入
export function validateEntry(draft, { categories, today }) {
  const errors = {};

  // 日期皆為 YYYY-MM-DD，可直接以字串比較先後
  if (!draft.date) errors.date = '請選擇發生日期';
  else if (draft.date > today) errors.date = '發生日期不可晚於今天';

  if (draft.type !== EXPENSE && draft.type !== INCOME) errors.type = '請選擇類型';

  if (!draft.categoryId) {
    errors.categoryId = '請選擇分類';
  } else {
    const category = categories.find((c) => c.id === draft.categoryId);
    if (!category) errors.categoryId = '找不到這個分類';
    else if (!errors.type && category.type !== draft.type) errors.categoryId = '分類與類型不符';
  }

  if (draft.paymentMethod) {
    if (draft.type === INCOME) errors.paymentMethod = '收入不可填付款方式';
    else if (!PAYMENT_METHODS.includes(draft.paymentMethod)) errors.paymentMethod = '請從清單選擇付款方式';
  }

  const amountText = String(draft.amount ?? '').trim();
  if (amountText === '') errors.amount = '請輸入金額';
  else if (parseAmount(amountText) === null) errors.amount = '金額必須是大於 0 的整數';

  return errors;
}

// 分類下拉選單選項：該類型、啟用中的分類，保留傳入的排序（由 Airtable 依 SortOrder 排好）
export function categoryOptions(categories, type) {
  return categories
    .filter((c) => c.type === type && c.isActive)
    .map((c) => ({ id: c.id, label: c.name }));
}

// 改變收支紀錄草稿的類型：類型不同時清空分類與付款方式，回傳新的草稿
export function changeEntryType(draft, type) {
  if (draft.type === type) return { ...draft };
  return { ...draft, type, categoryId: '', paymentMethod: '' };
}

// 彙總收支紀錄：收入合計、支出合計與結餘（收入 − 支出，可以是負數）
export function summarize(entries) {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.type === INCOME) income += entry.amount;
    else if (entry.type === EXPENSE) expense += entry.amount;
  }
  return { income, expense, balance: income - expense };
}

// 把已通過驗證的草稿轉為收支紀錄：金額轉成數字、只有支出保留付款方式、備註去除前後空白
export function draftToEntry(draft) {
  return {
    date: draft.date,
    type: draft.type,
    amount: parseAmount(draft.amount),
    categoryId: draft.categoryId,
    paymentMethod: draft.type === EXPENSE && draft.paymentMethod ? draft.paymentMethod : null,
    note: String(draft.note ?? '').trim(),
  };
}

// 把金額文字轉成正整數；不是大於 0 的整數時回傳 null
export function parseAmount(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return null;
  const amount = Number(text);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}
