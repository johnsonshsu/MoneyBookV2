// 記一筆頁：新增收支紀錄；網址帶 ?id=rec... 時為編輯模式，可修改或刪除
import {
  initPage, getAirtable, setLoading, showError, clearError, showToast, setFieldError, todayString,
  errorMessage, isAuthError, setFlash,
} from './common.js';
import {
  EXPENSE, PAYMENT_METHODS, validateEntry, changeEntryType, categoryOptions, draftToEntry,
  entryToDraft, changedEntryFields,
} from './rules.js';

const form = document.getElementById('entry-form');
const dateInput = document.getElementById('date');
const categorySelect = document.getElementById('category');
const amountInput = document.getElementById('amount');
const paymentGroup = document.getElementById('payment-method-group');
const paymentSelect = document.getElementById('payment-method');
const noteInput = document.getElementById('note');
const saveButton = document.getElementById('save-button');
const deleteButton = document.getElementById('delete-button');
const confirmDeleteButton = document.getElementById('confirm-delete-button');
const typeError = document.getElementById('type-error');

// 驗證錯誤的欄位名稱對應到畫面上的輸入元件
const FIELD_INPUTS = {
  date: dateInput,
  categoryId: categorySelect,
  amount: amountInput,
  paymentMethod: paymentSelect,
};

// 編輯模式時的收支紀錄 ID；新增模式為空字串
const entryId = new URLSearchParams(window.location.search).get('id') ?? '';

let categories = [];
// 編輯模式時，從 Airtable 讀到（或最近一次更新後）的收支紀錄
let originalEntry = null;
// 目前表單所顯示的類型；切換類型時用來判斷是否真的換了類型
let currentType = EXPENSE;

// 編輯時原本使用的分類：即使已停用也保留在選單中，且允許維持不變；新增時為空字串
function originalCategoryId() {
  return originalEntry?.categoryId ?? '';
}

// 刪除確認的 Modal
function deleteModal() {
  return window.bootstrap.Modal.getOrCreateInstance(document.getElementById('delete-modal'));
}

// 建立下拉選單的選項
function createOption(value, label) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  return option;
}

// 從畫面讀出目前的收支紀錄草稿
function readDraft() {
  return {
    date: dateInput.value,
    type: form.querySelector('input[name="type"]:checked')?.value ?? '',
    categoryId: categorySelect.value,
    amount: amountInput.value,
    paymentMethod: paymentSelect.value,
    note: noteInput.value,
  };
}

// 把收支紀錄草稿畫到表單上
function renderDraft(draft) {
  currentType = draft.type;
  // 每次重畫都更新日期上限，避免頁面跨過午夜後仍是前一天
  dateInput.max = todayString();
  dateInput.value = draft.date;
  for (const radio of form.querySelectorAll('input[name="type"]')) {
    radio.checked = radio.value === draft.type;
  }

  categorySelect.replaceChildren(
    createOption('', '請選擇分類'),
    ...categoryOptions(categories, draft.type, originalCategoryId()).map((o) => createOption(o.id, o.label)),
  );
  categorySelect.value = draft.categoryId;

  // 只有支出顯示付款方式
  paymentGroup.classList.toggle('d-none', draft.type !== EXPENSE);
  paymentSelect.value = draft.paymentMethod;

  amountInput.value = draft.amount;
  noteInput.value = draft.note;
}

// 顯示驗證錯誤；沒有錯誤的欄位清除錯誤
function renderErrors(errors) {
  for (const [field, input] of Object.entries(FIELD_INPUTS)) {
    setFieldError(input, errors[field] ?? '');
  }
  // 類型是一組單選鈕，錯誤訊息直接顯示在按鈕下方
  typeError.textContent = errors.type ?? '';
  typeError.classList.toggle('d-none', !errors.type);
  for (const radio of form.querySelectorAll('input[name="type"]')) {
    if (errors.type) radio.setAttribute('aria-describedby', typeError.id);
    else radio.removeAttribute('aria-describedby');
  }
}

// 驗證失敗時，把焦點移到畫面上第一個有錯誤的欄位（類型排在最前面）
function focusFirstError(errors) {
  const selector = errors.type ? 'input[name="type"]' : '.is-invalid';
  form.querySelector(selector)?.focus();
}

// 新增時的預設草稿：發生日期為今天、類型為支出
function emptyDraft() {
  return { date: todayString(), type: EXPENSE, categoryId: '', amount: '', paymentMethod: '', note: '' };
}

// 顯示存檔或刪除失敗：Token 錯誤需要前往設定頁的連結，顯示在頁面上方；其他錯誤以 Toast 提示
function showActionError(action, error) {
  if (isAuthError(error)) showError(error);
  else showToast(`${action}失敗：${errorMessage(error)}`, 'danger');
}

// 切換類型：清空分類與付款方式
function handleTypeChange(event) {
  // 畫面上的單選鈕已經是新類型，以切換前的類型交給規則模組判斷
  const draft = changeEntryType({ ...readDraft(), type: currentType }, event.target.value);
  renderDraft(draft);
  renderErrors({});
}

// 新增：存檔後保留發生日期、類型、分類、付款方式，清空金額與備註，方便連續記帳
async function createFromDraft(draft) {
  await getAirtable().createEntry(draftToEntry(draft));
  showToast('已儲存');
  renderDraft({ ...draft, amount: '', note: '' });
  amountInput.focus();
}

// 編輯：只送出有變更的欄位
async function updateFromDraft(draft) {
  const changes = changedEntryFields(originalEntry, draftToEntry(draft));
  if (Object.keys(changes).length === 0) {
    showToast('沒有需要更新的內容', 'secondary');
    return;
  }
  originalEntry = await getAirtable().updateEntry(entryId, changes);
  showToast('已更新');
  renderDraft(entryToDraft(originalEntry));
}

async function handleSubmit(event) {
  event.preventDefault();
  const draft = readDraft();
  const errors = validateEntry(draft, { categories, today: todayString(), keepCategoryId: originalCategoryId() });
  renderErrors(errors);
  if (Object.keys(errors).length > 0) {
    focusFirstError(errors);
    return;
  }

  saveButton.disabled = true;
  try {
    if (entryId) await updateFromDraft(draft);
    else await createFromDraft(draft);
    clearError();
  } catch (error) {
    showActionError('儲存', error);
  } finally {
    saveButton.disabled = false;
  }
}

// 確認刪除：永久刪除後回到首頁並顯示提示
async function handleConfirmDelete() {
  confirmDeleteButton.disabled = true;
  try {
    await getAirtable().deleteEntry(entryId);
    setFlash('已刪除收支紀錄');
    window.location.href = './index.html';
  } catch (error) {
    deleteModal().hide();
    showActionError('刪除', error);
  } finally {
    confirmDeleteButton.disabled = false;
  }
}

// 切換為編輯模式的畫面
function showEditMode() {
  document.getElementById('page-title').textContent = '編輯收支紀錄';
  document.title = '編輯收支紀錄 - MoneyBook';
  deleteButton.classList.remove('d-none');
}

async function load() {
  const loading = document.getElementById('loading');
  setLoading(loading, true);
  try {
    const airtable = getAirtable();
    categories = await airtable.listCategories();
    if (entryId) {
      showEditMode();
      originalEntry = await airtable.getEntry(entryId);
    }
    paymentSelect.replaceChildren(
      createOption('', '不指定'),
      ...PAYMENT_METHODS.map((m) => createOption(m, m)),
    );
    renderDraft(originalEntry ? entryToDraft(originalEntry) : emptyDraft());
    form.classList.remove('d-none');
  } catch (error) {
    showError(error);
  } finally {
    setLoading(loading, false);
  }
}

if (initPage('entry')) {
  for (const radio of form.querySelectorAll('input[name="type"]')) {
    radio.addEventListener('change', handleTypeChange);
  }
  form.addEventListener('submit', handleSubmit);
  deleteButton.addEventListener('click', () => deleteModal().show());
  confirmDeleteButton.addEventListener('click', handleConfirmDelete);
  load();
}
