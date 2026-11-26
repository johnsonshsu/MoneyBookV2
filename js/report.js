// 此頁面尚未完成：只畫出導覽列並檢查 Token
import { initPage, showNotReady } from './common.js';

if (initPage('report')) {
  showNotReady(document.getElementById('page-content'));
}
