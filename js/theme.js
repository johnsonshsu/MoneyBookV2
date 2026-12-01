// 主題設定：在 <head> 以一般 script 載入，畫面顯示前就套用，避免深色模式閃白
// 可選值：light（淺色）、dark（深色）、auto（跟隨系統，預設）
(() => {
  const THEME_KEY = 'MoneyBookV2.theme';
  const THEMES = ['light', 'dark', 'auto'];
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  let current = 'auto';

  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.includes(saved)) current = saved;
  } catch {
    // 瀏覽器禁止使用 localStorage 時，維持跟隨系統
  }

  // 把目前的選擇套用到 <html data-bs-theme>
  function apply() {
    const isDark = current === 'dark' || (current === 'auto' && systemDark.matches);
    document.documentElement.dataset.bsTheme = isDark ? 'dark' : 'light';
  }

  apply();
  // 系統主題改變時，跟隨系統的頁面立即更新
  systemDark.addEventListener('change', apply);

  window.moneyBookTheme = {
    get: () => current,
    set(theme) {
      if (!THEMES.includes(theme)) return;
      current = theme;
      apply();
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // 無法儲存時，只在本頁套用
      }
    },
  };
})();
