// 共用模組：導覽列、設定讀寫、Token 檢查、提示訊息、讀取中狀態、金額與日期格式化
import { createAirtable, AirtableError } from './airtable.js';
import { INCOME } from './rules.js';

// localStorage 鍵名（專案代號.項目）
const TOKEN_KEY = 'MoneyBookV2.token';
const BASE_ID_KEY = 'MoneyBookV2.baseId';
// 換頁後要顯示的提示訊息（sessionStorage）
const FLASH_KEY = 'MoneyBookV2.flash';

// 導覽列項目，順序依 PRD
const NAV_ITEMS = [
  { key: 'index', href: './index.html', label: '首頁', icon: 'house' },
  { key: 'entry', href: './entry.html', label: '記一筆', icon: 'plus-circle' },
  { key: 'list', href: './list.html', label: '月明細', icon: 'list-ul' },
  { key: 'report', href: './report.html', label: '統計', icon: 'pie-chart' },
  { key: 'categories', href: './categories.html', label: '分類', icon: 'tags' },
  { key: 'settings', href: './settings.html', label: '設定', icon: 'gear' },
];

// 主題選項；套用與儲存由 theme.js 處理
const THEME_ITEMS = [
  { value: 'light', label: '淺色', icon: 'sun' },
  { value: 'dark', label: '深色', icon: 'moon-stars' },
  { value: 'auto', label: '跟隨系統', icon: 'circle-half' },
];

// 建立裝飾用圖示（旁邊一定有文字，所以對螢幕閱讀器隱藏）
export function createIcon(name) {
  const icon = document.createElement('i');
  icon.className = `bi bi-${name} me-1`;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

// 讀取 Token 與 Base ID
export function getSettings() {
  return {
    token: localStorage.getItem(TOKEN_KEY) ?? '',
    baseId: localStorage.getItem(BASE_ID_KEY) ?? '',
  };
}

// 儲存 Token 與 Base ID
export function saveSettings({ token, baseId }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(BASE_ID_KEY, baseId);
}

// 清除 Token 與 Base ID
export function clearSettings() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(BASE_ID_KEY);
}

// 是否已設定 Token 與 Base ID
export function hasSettings() {
  const { token, baseId } = getSettings();
  return token !== '' && baseId !== '';
}

// 依目前設定建立 Airtable 存取物件
export function getAirtable() {
  const { token, baseId } = getSettings();
  return createAirtable({ token, baseId, fetch: window.fetch.bind(window) });
}

// 初始化頁面：畫出導覽列；需要 Token 的頁面在未設定時導向設定頁
// 回傳 false 代表已導向設定頁，頁面不應繼續執行
export function initPage(pageKey, { requireSettings = true } = {}) {
  if (requireSettings && !hasSettings()) {
    window.location.replace('./settings.html');
    return false;
  }
  renderNavbar(pageKey);
  showFlash();
  return true;
}

// 設定換頁後要顯示的提示，例如刪除後回到首頁時顯示「已刪除」
export function setFlash(message) {
  sessionStorage.setItem(FLASH_KEY, message);
}

// 顯示並清除換頁前設定的提示
function showFlash() {
  const message = sessionStorage.getItem(FLASH_KEY);
  if (!message) return;
  sessionStorage.removeItem(FLASH_KEY);
  showToast(message);
}

// 畫出導覽列
function renderNavbar(activeKey) {
  const container = document.getElementById('navbar');
  if (!container) return;

  const nav = document.createElement('nav');
  nav.className = 'navbar navbar-expand-md bg-primary mb-3';
  nav.dataset.bsTheme = 'dark';

  const inner = document.createElement('div');
  inner.className = 'container';

  const brand = document.createElement('a');
  brand.className = 'navbar-brand';
  brand.href = './index.html';
  brand.textContent = 'MoneyBook';

  const toggler = document.createElement('button');
  toggler.className = 'navbar-toggler';
  toggler.type = 'button';
  toggler.setAttribute('data-bs-toggle', 'collapse');
  toggler.setAttribute('data-bs-target', '#navbarMenu');
  toggler.setAttribute('aria-controls', 'navbarMenu');
  toggler.setAttribute('aria-expanded', 'false');
  toggler.setAttribute('aria-label', '切換選單');
  const togglerIcon = document.createElement('span');
  togglerIcon.className = 'navbar-toggler-icon';
  toggler.append(togglerIcon);

  const collapse = document.createElement('div');
  collapse.className = 'collapse navbar-collapse';
  collapse.id = 'navbarMenu';

  const list = document.createElement('ul');
  list.className = 'navbar-nav ms-auto';
  for (const item of NAV_ITEMS) {
    const li = document.createElement('li');
    li.className = 'nav-item';
    const link = document.createElement('a');
    link.className = 'nav-link';
    link.href = item.href;
    link.append(createIcon(item.icon), item.label);
    if (item.key === activeKey) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
    li.append(link);
    list.append(li);
  }
  list.append(createThemeMenu());
  collapse.append(list);

  inner.append(brand, toggler, collapse);
  nav.append(inner);
  container.replaceChildren(createSkipLink(), nav);
}

// 「跳到主要內容」連結：平時隱藏，用鍵盤 Tab 聚焦時才顯示
function createSkipLink() {
  const main = document.querySelector('main');
  if (!main) return '';
  main.id = 'main-content';
  main.tabIndex = -1;

  const link = document.createElement('a');
  link.className = 'visually-hidden-focusable btn btn-light m-2';
  link.href = '#main-content';
  link.textContent = '跳到主要內容';
  return link;
}

// 導覽列的主題切換選單
function createThemeMenu() {
  const li = document.createElement('li');
  li.className = 'nav-item dropdown';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nav-link dropdown-toggle';
  button.setAttribute('data-bs-toggle', 'dropdown');
  button.setAttribute('aria-expanded', 'false');
  button.append(createIcon('circle-half'), '主題');

  const menu = document.createElement('ul');
  menu.className = 'dropdown-menu dropdown-menu-end';

  const options = THEME_ITEMS.map((theme) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'dropdown-item';
    option.append(createIcon(theme.icon), theme.label);
    option.addEventListener('click', () => {
      window.moneyBookTheme.set(theme.value);
      markSelected();
    });
    const item = document.createElement('li');
    item.append(option);
    menu.append(item);
    return { option, value: theme.value };
  });

  // 標示目前選擇的主題
  function markSelected() {
    const current = window.moneyBookTheme.get();
    for (const { option, value } of options) {
      option.classList.toggle('active', value === current);
      option.setAttribute('aria-pressed', String(value === current));
    }
  }
  markSelected();

  li.append(button, menu);
  return li;
}

// 顯示 Toast 提示；variant 為 Bootstrap 顏色（success、danger 等）
export function showToast(message, variant = 'success') {
  let area = document.getElementById('toast-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'toast-area';
    area.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    document.body.append(area);
  }

  const toast = document.createElement('div');
  toast.className = `toast align-items-center text-bg-${variant} border-0`;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.setAttribute('aria-atomic', 'true');

  const wrapper = document.createElement('div');
  wrapper.className = 'd-flex';
  const body = document.createElement('div');
  body.className = 'toast-body';
  body.textContent = message;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn-close btn-close-white me-2 m-auto';
  close.setAttribute('data-bs-dismiss', 'toast');
  close.setAttribute('aria-label', '關閉');
  wrapper.append(body, close);
  toast.append(wrapper);
  area.append(toast);

  toast.addEventListener('hidden.bs.toast', () => toast.remove());
  window.bootstrap.Toast.getOrCreateInstance(toast).show();
}

// 取得可以顯示給使用者的錯誤訊息；非 Airtable 錯誤不顯示原始內容，改輸出到 console
export function errorMessage(error) {
  if (error instanceof AirtableError) return error.message;
  console.error(error);
  return '發生未預期的錯誤，請稍後再試';
}

// 是否為 Token 無效或權限不足的錯誤
export function isAuthError(error) {
  return error instanceof AirtableError && error.kind === 'auth';
}

// 清除頁面上方的錯誤
export function clearError() {
  document.getElementById('page-alert')?.replaceChildren();
}

// 在頁面上方顯示錯誤；Token 錯誤時附上前往設定頁的連結
export function showError(error) {
  const container = document.getElementById('page-alert');
  const message = errorMessage(error);
  if (!container) {
    showToast(message, 'danger');
    return;
  }

  const alert = document.createElement('div');
  alert.className = 'alert alert-danger';
  alert.setAttribute('role', 'alert');
  alert.append(document.createTextNode(message));
  if (isAuthError(error)) {
    alert.append(document.createTextNode('，'));
    const link = document.createElement('a');
    link.href = './settings.html';
    link.className = 'alert-link';
    link.textContent = '前往設定頁';
    alert.append(link);
  }
  container.replaceChildren(alert);
}

// zh-TW 的整數千分位格式；Intl 在 zh-TW 下的新台幣符號是「$」，所以自行加上「NT$」
const amountFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
const CURRENCY_PREFIX = 'NT$';

// zh-TW 的日期格式，例如 2026/11/26
const dateFormat = new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });

// zh-TW 的年月格式，例如 2026年11月
const monthFormat = new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: 'long' });

// 格式化金額，例如 NT$1,234；負數時前面加「−」
export function formatAmount(amount) {
  const sign = amount < 0 ? '−' : '';
  return `${sign}${CURRENCY_PREFIX}${amountFormat.format(Math.abs(amount))}`;
}

// 格式化收支紀錄的金額：收入加「+」、支出加「−」
export function formatEntryAmount(entry) {
  const sign = entry.type === INCOME ? '+' : '−';
  return `${sign}${formatAmount(entry.amount)}`;
}

// 收支紀錄金額的文字顏色：收入綠色、支出紅色（Bootstrap 類別）
export function entryAmountClass(entry) {
  return entry.type === INCOME ? 'text-success' : 'text-danger';
}

// 格式化 YYYY-MM-DD 日期；以當地時間解讀，避免時區造成前一天
export function formatDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

// 格式化 YYYY-MM 月份，例如 2026年11月
export function formatMonth(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return monthFormat.format(new Date(year, monthNumber - 1, 1));
}

// 取得瀏覽器所在時區的今天日期（YYYY-MM-DD）
export function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// 在欄位下方顯示錯誤訊息；錯誤元素的 id 為「欄位 id-error」，message 為空字串時清除錯誤
// 有錯誤時同步設定 aria-invalid 與 aria-describedby，讓螢幕閱讀器讀得到錯誤訊息
export function setFieldError(input, message) {
  const errorElement = document.getElementById(`${input.id}-error`);
  if (errorElement) errorElement.textContent = message;
  input.classList.toggle('is-invalid', message !== '');
  if (message !== '') {
    input.setAttribute('aria-invalid', 'true');
    if (errorElement) input.setAttribute('aria-describedby', errorElement.id);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

// 顯示或隱藏讀取中的 spinner
export function setLoading(element, isLoading) {
  if (!element) return;
  if (isLoading) {
    const spinner = document.createElement('div');
    spinner.className = 'd-flex justify-content-center my-4';
    const icon = document.createElement('div');
    icon.className = 'spinner-border text-primary';
    icon.setAttribute('role', 'status');
    const label = document.createElement('span');
    label.className = 'visually-hidden';
    label.textContent = '讀取中…';
    icon.append(label);
    spinner.append(icon);
    element.replaceChildren(spinner);
  } else {
    element.replaceChildren();
  }
}

// 尚未完成的頁面顯示提示
export function showNotReady(element) {
  if (!element) return;
  const notice = document.createElement('div');
  notice.className = 'alert alert-secondary';
  notice.textContent = '此頁面尚未完成';
  element.replaceChildren(notice);
}
