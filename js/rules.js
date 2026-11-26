// 收支規則模組：純函式，不碰 DOM、不碰網路、不讀系統時間

// 類型代碼
export const EXPENSE = 'Expense';
export const INCOME = 'Income';

// 把分類依類型分成支出與收入兩組，保留原本的排序
export function groupCategoriesByType(categories) {
  const groups = { [EXPENSE]: [], [INCOME]: [] };
  for (const category of categories) {
    groups[category.type]?.push(category);
  }
  return groups;
}
