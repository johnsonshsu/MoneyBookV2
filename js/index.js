// 首頁：本月收入、支出、結餘三張卡片，以及最近 10 筆收支紀錄
import {
  initPage, getAirtable, setLoading, showError, todayString,
  formatAmount, formatEntryAmount, entryAmountClass, formatDate, formatMonth, createIcon,
} from './common.js';
import { summarize } from './rules.js';

const RECENT_LIMIT = 10;

// 畫出本月收入、支出、結餘；本月沒有收支紀錄時顯示提示
function renderSummary(entries) {
  document.getElementById('month-empty').classList.toggle('d-none', entries.length > 0);
  const { income, expense, balance } = summarize(entries);
  document.getElementById('income-total').textContent = formatAmount(income);
  document.getElementById('expense-total').textContent = formatAmount(expense);
  const balanceElement = document.getElementById('balance-total');
  balanceElement.textContent = formatAmount(balance);
  // 結餘為負數時用紅色
  balanceElement.classList.toggle('text-danger', balance < 0);
}

// 畫出一筆收支紀錄：點擊後進入編輯
function renderEntry(entry, categoryNames) {
  const item = document.createElement('a');
  item.className = 'list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-2';
  item.href = `./entry.html?id=${encodeURIComponent(entry.id)}`;

  const info = document.createElement('div');
  info.className = 'text-truncate';
  const category = document.createElement('div');
  // 分類名稱與金額同色：收入綠色、支出紅色
  category.className = `fw-semibold ${entryAmountClass(entry)}`;
  category.textContent = categoryNames.get(entry.categoryId) ?? '（未知分類）';
  const meta = document.createElement('div');
  meta.className = 'small text-body-secondary text-truncate';
  meta.textContent = entry.note ? `${formatDate(entry.date)}・${entry.note}` : formatDate(entry.date);
  info.append(category, meta);

  const amount = document.createElement('div');
  amount.className = `fw-bold text-nowrap amount ${entryAmountClass(entry)}`;
  amount.textContent = formatEntryAmount(entry);

  item.append(info, amount);
  return item;
}

// 畫出最近的收支紀錄；沒有任何收支紀錄時顯示提示
function renderRecent(entries, categoryNames) {
  const list = document.getElementById('recent-entries');
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'list-group-item text-body-secondary';
    const message = document.createElement('div');
    message.textContent = '尚無收支紀錄';
    const addLink = document.createElement('a');
    addLink.className = 'btn btn-primary mt-2';
    addLink.href = './entry.html';
    addLink.append(createIcon('plus-circle'), '記一筆');
    empty.append(message, addLink);
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...entries.map((entry) => renderEntry(entry, categoryNames)));
}

async function load() {
  const loading = document.getElementById('loading');
  setLoading(loading, true);
  try {
    const airtable = getAirtable();
    const month = todayString().slice(0, 7);
    // 依序呼叫，避免同時送出多個請求超過速率限制
    const categories = await airtable.listCategories();
    const monthEntries = await airtable.listEntries({ month });
    const recentEntries = await airtable.listEntries({ limit: RECENT_LIMIT });

    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    document.getElementById('month-title').textContent = `本月（${formatMonth(month)}）`;
    renderSummary(monthEntries);
    renderRecent(recentEntries, categoryNames);
    document.getElementById('home-content').classList.remove('d-none');
  } catch (error) {
    showError(error);
  } finally {
    setLoading(loading, false);
  }
}

if (initPage('index')) {
  load();
}
