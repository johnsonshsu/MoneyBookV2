// 記一筆頁：新增收支紀錄
import {
  initPage, getAirtable, setLoading, showError, clearError, showToast, setFieldError, todayString,
  errorMessage, isAuthError,
} from './common.js';
import {
  EXPENSE, PAYMENT_METHODS, validateEntry, changeEntryType, categoryOptions, draftToEntry,
} from './rules.js';

const form = document.getElementById('entry-form');
const dateInput = document.getElementById('date');
const categorySelect = document.getElementById('category');
const amountInput = document.getElementById('amount');
const paymentGroup = document.getElementById('payment-method-group');
const paymentSelect = document.getElementById('payment-method');
const noteInput = document.getElementById('note');
const saveButton = document.getElementById('save-button');
const typeError = document.getElementById('type-error');

// 驗證錯誤的欄位名稱對應到畫面上的輸入元件
const FIELD_INPUTS = {
  date: dateInput,
  categoryId: categorySelect,
  amount: amountInput,
  paymentMethod: paymentSelect,
};

let categories = [];
// 目前表單所顯示的類型；切換類型時用來判斷是否真的換了類型
let currentType = EXPENSE;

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
    ...categoryOptions(categories, draft.type).map((o) => createOption(o.id, o.label)),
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
}

// 新增時的預設草稿：發生日期為今天、類型為支出
function emptyDraft() {
  return { date: todayString(), type: EXPENSE, categoryId: '', amount: '', paymentMethod: '', note: '' };
}

// 切換類型：清空分類與付款方式
function handleTypeChange(event) {
  // 畫面上的單選鈕已經是新類型，以切換前的類型交給規則模組判斷
  const draft = changeEntryType({ ...readDraft(), type: currentType }, event.target.value);
  renderDraft(draft);
  renderErrors({});
}

async function handleSubmit(event) {
  event.preventDefault();
  const draft = readDraft();
  const errors = validateEntry(draft, { categories, today: todayString() });
  renderErrors(errors);
  if (Object.keys(errors).length > 0) return;

  saveButton.disabled = true;
  try {
    await getAirtable().createEntry(draftToEntry(draft));
    clearError();
    showToast('已儲存');
    // 保留發生日期、類型、分類、付款方式，清空金額與備註，方便連續記帳
    renderDraft({ ...draft, amount: '', note: '' });
    amountInput.focus();
  } catch (error) {
    // Token 錯誤需要前往設定頁的連結，顯示在頁面上方；其他錯誤以 Toast 提示
    if (isAuthError(error)) showError(error);
    else showToast(`儲存失敗：${errorMessage(error)}`, 'danger');
  } finally {
    saveButton.disabled = false;
  }
}

async function load() {
  const loading = document.getElementById('loading');
  setLoading(loading, true);
  try {
    categories = await getAirtable().listCategories();
    paymentSelect.replaceChildren(
      createOption('', '不指定'),
      ...PAYMENT_METHODS.map((m) => createOption(m, m)),
    );
    renderDraft(emptyDraft());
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
  load();
}
