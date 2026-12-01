// 分類頁（唯讀）：分支出、收入兩區，依排序列出分類
import { initPage, getAirtable, setLoading, showError } from './common.js';
import { groupCategoriesByType, EXPENSE, INCOME } from './rules.js';

const SECTIONS = [
  { type: EXPENSE, title: '支出' },
  { type: INCOME, title: '收入' },
];

// 畫出一個類型的分類清單
function renderSection(title, categories) {
  const col = document.createElement('div');
  col.className = 'col-12 col-md-6';

  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('h2');
  header.className = 'card-header fs-6 fw-bold lh-base mb-0';
  header.textContent = title;
  card.append(header);

  const list = document.createElement('ul');
  list.className = 'list-group list-group-flush';
  if (categories.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'list-group-item text-body-secondary';
    empty.textContent = '尚無分類';
    list.append(empty);
  }
  for (const category of categories) {
    const item = document.createElement('li');
    item.className = 'list-group-item d-flex justify-content-between align-items-center';
    const name = document.createElement('span');
    name.textContent = category.name;
    item.append(name);
    if (!category.isActive) {
      item.classList.add('text-body-secondary');
      const badge = document.createElement('span');
      badge.className = 'badge text-bg-secondary';
      badge.textContent = '已停用';
      item.append(badge);
    }
    list.append(item);
  }
  card.append(list);
  col.append(card);
  return col;
}

async function load() {
  const loading = document.getElementById('loading');
  const container = document.getElementById('category-groups');
  setLoading(loading, true);
  try {
    const categories = await getAirtable().listCategories();
    const groups = groupCategoriesByType(categories);
    container.replaceChildren(...SECTIONS.map((s) => renderSection(s.title, groups[s.type])));
  } catch (error) {
    showError(error);
  } finally {
    setLoading(loading, false);
  }
}

if (initPage('categories')) {
  load();
}
