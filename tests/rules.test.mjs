// 收支規則模組的測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupCategoriesByType } from '../js/rules.js';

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
