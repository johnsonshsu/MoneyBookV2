// 收支規則模組的測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  groupCategoriesByType, validateEntry, changeEntryType, categoryOptions, draftToEntry, summarize,
} from '../js/rules.js';

// 驗證收支紀錄時共用的分類與日期
const CATEGORIES = [
  { id: 'food', name: '餐飲', type: 'Expense', sortOrder: 1, isActive: true },
  { id: 'old', name: '舊分類', type: 'Expense', sortOrder: 2, isActive: false },
  { id: 'salary', name: '薪資', type: 'Income', sortOrder: 1, isActive: true },
];
const TODAY = '2026-11-26';

// 一筆合法的支出草稿，測試時只改需要的欄位
function expenseDraft(overrides = {}) {
  return {
    date: '2026-11-26',
    type: 'Expense',
    categoryId: 'food',
    amount: '150',
    paymentMethod: '現金',
    note: '',
    ...overrides,
  };
}

test('groupCategoriesByType 把分類分成支出與收入兩組，並保留原本的排序', () => {
  const categories = [
    { id: 'e1', name: '餐飲', type: 'Expense', sortOrder: 1, isActive: true },
    { id: 'i1', name: '薪資', type: 'Income', sortOrder: 1, isActive: true },
    { id: 'e2', name: '交通', type: 'Expense', sortOrder: 2, isActive: false },
    { id: 'i2', name: '獎金', type: 'Income', sortOrder: 2, isActive: true },
  ];

  const groups = groupCategoriesByType(categories);

  assert.deepEqual(groups.Expense.map((c) => c.id), ['e1', 'e2']);
  assert.deepEqual(groups.Income.map((c) => c.id), ['i1', 'i2']);
});

test('groupCategoriesByType 沒有某類型的分類時回傳空陣列', () => {
  const groups = groupCategoriesByType([]);

  assert.deepEqual(groups, { Expense: [], Income: [] });
});

test('validateEntry：欄位都正確的支出沒有錯誤', () => {
  const errors = validateEntry(expenseDraft(), { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, {});
});

test('validateEntry：缺少必填欄位時，各欄位都有錯誤訊息', () => {
  const errors = validateEntry(
    { date: '', type: '', categoryId: '', amount: '', paymentMethod: '', note: '' },
    { categories: CATEGORIES, today: TODAY },
  );

  assert.deepEqual(errors, {
    date: '請選擇發生日期',
    type: '請選擇類型',
    categoryId: '請選擇分類',
    amount: '請輸入金額',
  });
});

for (const amount of ['0', '-100', '12.5', 'abc', '1e3']) {
  test(`validateEntry：金額 ${amount} 不是大於 0 的整數`, () => {
    const errors = validateEntry(expenseDraft({ amount }), { categories: CATEGORIES, today: TODAY });

    assert.deepEqual(errors, { amount: '金額必須是大於 0 的整數' });
  });
}

test('validateEntry：發生日期晚於今天時有錯誤', () => {
  const errors = validateEntry(expenseDraft({ date: '2026-11-27' }), { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, { date: '發生日期不可晚於今天' });
});

test('validateEntry：發生日期是今天或更早都可以', () => {
  for (const date of ['2026-11-26', '2025-12-31']) {
    const errors = validateEntry(expenseDraft({ date }), { categories: CATEGORIES, today: TODAY });
    assert.deepEqual(errors, {}, date);
  }
});

test('validateEntry：分類的類型與收支紀錄不同時有錯誤', () => {
  const errors = validateEntry(expenseDraft({ categoryId: 'salary' }), { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, { categoryId: '分類與類型不符' });
});

test('validateEntry：分類不存在時有錯誤', () => {
  const errors = validateEntry(expenseDraft({ categoryId: 'missing' }), { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, { categoryId: '找不到這個分類' });
});

test('validateEntry：收入填了付款方式時有錯誤', () => {
  const draft = expenseDraft({ type: 'Income', categoryId: 'salary', paymentMethod: '轉帳' });

  const errors = validateEntry(draft, { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, { paymentMethod: '收入不可填付款方式' });
});

test('validateEntry：收入不填付款方式沒有錯誤', () => {
  const draft = expenseDraft({ type: 'Income', categoryId: 'salary', paymentMethod: '' });

  assert.deepEqual(validateEntry(draft, { categories: CATEGORIES, today: TODAY }), {});
});

test('validateEntry：支出的付款方式可以不填，但填了就必須在清單中', () => {
  assert.deepEqual(validateEntry(expenseDraft({ paymentMethod: '' }), { categories: CATEGORIES, today: TODAY }), {});

  const errors = validateEntry(expenseDraft({ paymentMethod: '比特幣' }), { categories: CATEGORIES, today: TODAY });
  assert.deepEqual(errors, { paymentMethod: '請從清單選擇付款方式' });
});

test('changeEntryType：改變類型時清空分類與付款方式，其他欄位保留', () => {
  const draft = expenseDraft({ note: '午餐' });

  const changed = changeEntryType(draft, 'Income');

  assert.deepEqual(changed, {
    date: '2026-11-26',
    type: 'Income',
    categoryId: '',
    amount: '150',
    paymentMethod: '',
    note: '午餐',
  });
  assert.equal(draft.type, 'Expense', '不可修改原本的草稿');
});

test('changeEntryType：選回相同類型時不清空任何欄位', () => {
  const draft = expenseDraft();

  assert.deepEqual(changeEntryType(draft, 'Expense'), draft);
});

// 分類由 Airtable 依 SortOrder 排好（docs/Airtable.md：不要讀回來再自己排序），這裡保留原順序
test('categoryOptions：只列出該類型、啟用中的分類，並保留排序', () => {
  const categories = [
    { id: 'food', name: '餐飲', type: 'Expense', sortOrder: 1, isActive: true },
    { id: 'salary', name: '薪資', type: 'Income', sortOrder: 1, isActive: true },
    { id: 'old', name: '舊分類', type: 'Expense', sortOrder: 2, isActive: false },
    { id: 'shop', name: '購物', type: 'Expense', sortOrder: 3, isActive: true },
  ];

  assert.deepEqual(categoryOptions(categories, 'Expense'), [
    { id: 'food', label: '餐飲' },
    { id: 'shop', label: '購物' },
  ]);
  assert.deepEqual(categoryOptions(categories, 'Income'), [{ id: 'salary', label: '薪資' }]);
});

test('draftToEntry：支出草稿轉為收支紀錄，金額轉成數字、備註去除前後空白', () => {
  const entry = draftToEntry(expenseDraft({ amount: ' 150 ', note: '  午餐 ' }));

  assert.deepEqual(entry, {
    date: '2026-11-26', type: 'Expense', amount: 150, categoryId: 'food', paymentMethod: '現金', note: '午餐',
  });
});

test('draftToEntry：收入不帶付款方式，支出未選付款方式時為 null', () => {
  const income = draftToEntry(expenseDraft({ type: 'Income', categoryId: 'salary', paymentMethod: '轉帳' }));
  const expense = draftToEntry(expenseDraft({ paymentMethod: '' }));

  assert.equal(income.paymentMethod, null);
  assert.equal(expense.paymentMethod, null);
});

test('validateEntry：金額可以是數字型別的正整數', () => {
  const errors = validateEntry(expenseDraft({ amount: 1200 }), { categories: CATEGORIES, today: TODAY });

  assert.deepEqual(errors, {});
});

test('summarize：計算收入合計、支出合計與結餘', () => {
  const entries = [
    { type: 'Income', amount: 50000 },
    { type: 'Expense', amount: 150 },
    { type: 'Expense', amount: 30 },
    { type: 'Income', amount: 2000 },
  ];

  assert.deepEqual(summarize(entries), { income: 52000, expense: 180, balance: 51820 });
});

test('summarize：支出大於收入時結餘為負數', () => {
  const entries = [
    { type: 'Income', amount: 100 },
    { type: 'Expense', amount: 350 },
  ];

  assert.deepEqual(summarize(entries), { income: 100, expense: 350, balance: -250 });
});

test('summarize：沒有任何收支紀錄時全部為 0', () => {
  assert.deepEqual(summarize([]), { income: 0, expense: 0, balance: 0 });
});
