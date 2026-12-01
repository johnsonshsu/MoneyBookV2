// 設定頁：輸入、儲存與清除 Airtable 的 Token 與 Base ID
import { initPage, getSettings, saveSettings, clearSettings, showToast, setFieldError } from './common.js';

const BASE_ID_PATTERN = /^app[A-Za-z0-9]{14}$/;

initPage('settings', { requireSettings: false });

const form = document.getElementById('settings-form');
const tokenInput = document.getElementById('token');
const baseIdInput = document.getElementById('base-id');
const clearModal = new window.bootstrap.Modal(document.getElementById('clear-modal'));

const toggleTokenButton = document.getElementById('toggle-token-button');

// 切換 Token 顯示或隱藏
function setTokenVisible(visible) {
  tokenInput.type = visible ? 'text' : 'password';
  toggleTokenButton.setAttribute('aria-pressed', String(visible));
  toggleTokenButton.querySelector('.bi').className = visible ? 'bi bi-eye-slash' : 'bi bi-eye';
}

toggleTokenButton.addEventListener('click', () => {
  setTokenVisible(tokenInput.type === 'password');
});

// 帶入目前的設定（Token 欄位為 password，不顯示明碼）
const current = getSettings();
tokenInput.value = current.token;
baseIdInput.value = current.baseId;

// 檢查欄位，回傳是否通過
function validate(token, baseId) {
  let valid = true;

  let tokenError = '';
  if (token === '') tokenError = '請輸入 Token';
  else if (!token.startsWith('pat')) tokenError = 'Token 應以 pat 開頭';
  setFieldError(tokenInput, tokenError);
  if (tokenError) valid = false;

  let baseIdError = '';
  if (baseId === '') baseIdError = '請輸入 Base ID';
  else if (!BASE_ID_PATTERN.test(baseId)) baseIdError = 'Base ID 應為 app 開頭、共 17 個字元';
  setFieldError(baseIdInput, baseIdError);
  if (baseIdError) valid = false;

  return valid;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const token = tokenInput.value.trim();
  const baseId = baseIdInput.value.trim();
  if (!validate(token, baseId)) {
    // 焦點移到第一個有錯誤的欄位
    form.querySelector('.is-invalid')?.focus();
    return;
  }

  saveSettings({ token, baseId });
  showToast('設定已儲存');
});

document.getElementById('clear-button').addEventListener('click', () => {
  clearModal.show();
});

document.getElementById('confirm-clear-button').addEventListener('click', () => {
  clearSettings();
  setTokenVisible(false);
  tokenInput.value = '';
  baseIdInput.value = '';
  setFieldError(tokenInput, '');
  setFieldError(baseIdInput, '');
  clearModal.hide();
  showToast('設定已清除');
});
