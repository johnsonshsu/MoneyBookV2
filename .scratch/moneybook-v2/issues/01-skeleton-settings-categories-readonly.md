# 01: 網站骨架、設定頁與唯讀分類清單

**Parent:** `docs/spec.md`

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**What to build:** 打通第一條從畫面到 Airtable 的完整路徑。使用者第一次開啟網站時被帶到設定頁，輸入自己的 Token 與 Base ID 後，可以在分類頁看到 Airtable 裡的分類（支出、收入兩區，依排序）。同時建立所有頁面共用的導覽列、Airtable 存取模組的基礎能力，以及 `node --test` 測試環境，讓後續 ticket 都能沿用。

- [ ] 所有頁面使用相同的 Bootstrap 導覽列，順序為首頁、記一筆、月明細、統計、分類、設定；尚未完成的頁面顯示「尚未完成」
- [ ] 未設定 Token 時，開啟任何頁面都自動導向設定頁
- [ ] 設定頁可輸入 Token（type="password"）與 Base ID，存入 localStorage 的 `MoneyBookV2.token`、`MoneyBookV2.baseId`；有「清除設定」按鈕
- [ ] Airtable 存取模組不直接讀 localStorage、不直接綁全域 fetch：Token、Base ID 與 fetch 由呼叫端提供
- [ ] Airtable 存取模組讀取時依 `offset` 讀完所有分頁
- [ ] Airtable 錯誤對應：429 顯示「操作太頻繁，請 30 秒後再試」；401／403 顯示「Token 無效或權限不足」並附設定頁連結；422 把 Airtable 訊息輸出到 console；錯誤內容不含 Token
- [ ] `listCategories` 回傳領域物件 `{ id, name, type, sortOrder, isActive }`，不外流 Airtable 的 fields 結構
- [ ] 分類頁（唯讀）分「支出」「收入」兩區，依 SortOrder 列出所有分類，停用的分類有標示
- [ ] 讀取時顯示 spinner
- [ ] 以 `node --test` 執行測試（不新增 npm 套件與 package.json），涵蓋：分頁合併、Authorization 標頭、錯誤對應（429／401／403／422／其他）且不含 Token、分類欄位轉換
- [ ] 在 Browser 面板（http://localhost）驗證：未設定導向設定頁、設定後分類頁顯示 12 個初始分類、Token 錯誤時出現正確提示、手機尺寸版面正常
