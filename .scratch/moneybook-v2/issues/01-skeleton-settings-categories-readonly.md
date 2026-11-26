# 01: 網站骨架、設定頁與唯讀分類清單

**Parent:** `docs/spec.md`

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**What to build:** 打通第一條從畫面到 Airtable 的完整路徑。使用者第一次開啟網站時被帶到設定頁，輸入自己的 Token 與 Base ID 後，可以在分類頁看到 Airtable 裡的分類（支出、收入兩區，依排序）。同時建立所有頁面共用的導覽列、Airtable 存取模組的基礎能力，以及 `node --test` 測試環境，讓後續 ticket 都能沿用。

- [x] 所有頁面使用相同的 Bootstrap 導覽列，順序為首頁、記一筆、月明細、統計、分類、設定；尚未完成的頁面顯示「尚未完成」
- [x] 未設定 Token 時，開啟任何頁面都自動導向設定頁
- [x] 設定頁可輸入 Token（type="password"）與 Base ID，存入 localStorage 的 `MoneyBookV2.token`、`MoneyBookV2.baseId`；有「清除設定」按鈕
- [x] Airtable 存取模組不直接讀 localStorage、不直接綁全域 fetch：Token、Base ID 與 fetch 由呼叫端提供
- [x] Airtable 存取模組讀取時依 `offset` 讀完所有分頁
- [x] Airtable 錯誤對應：429 顯示「操作太頻繁，請 30 秒後再試」；401／403 顯示「Token 無效或權限不足」並附設定頁連結；422 把 Airtable 訊息輸出到 console；錯誤內容不含 Token
- [x] `listCategories` 回傳領域物件 `{ id, name, type, sortOrder, isActive }`，不外流 Airtable 的 fields 結構
- [x] 分類頁（唯讀）分「支出」「收入」兩區，依 SortOrder 列出所有分類，停用的分類有標示（目前沒有停用的分類，畫面上尚未實際看到標示）
- [x] 讀取時顯示 spinner
- [x] 以 `node --test` 執行測試（不新增 npm 套件與 package.json），涵蓋：分頁合併、Authorization 標頭、錯誤對應（429／401／403／422／其他）且不含 Token、分類欄位轉換
- [ ] 在 Browser 面板（http://localhost）驗證：未設定導向設定頁、設定後分類頁顯示 12 個初始分類、Token 錯誤時出現正確提示、手機尺寸版面正常（Token 錯誤的提示以直接呼叫 `showError` 驗證畫面，尚未用錯誤 Token 實測；其餘三項已驗證）

## Comments

### 2026-11-26 實作完成（commit `0c59f15`）
- 測試：`node --test` 共 12 項全部通過（Airtable 存取模組 10 項、收支規則模組 2 項）
- Browser 面板已驗證：未設定導向設定頁、設定頁欄位驗證與清除設定的 Modal、分類頁顯示 12 個初始分類、手機尺寸版面與漢堡選單、console 無錯誤
- 尚未驗證：用錯誤 Token 實際觸發「Token 無效或權限不足」提示（需使用者自行輸入）；停用分類的標示（目前沒有停用的分類）
- Code review 後的修正：
  - 加強「錯誤內容不含 Token」的測試後，發現 422 時 Airtable 訊息原樣輸出到 console，改為輸出前遮蔽 Token
  - 測試用假值改為不以 pat／app 開頭，避免部署前檢查誤報
- 延後到後續 ticket：zh-TW 金額與日期格式化（ticket 03）、類型的中文名稱共用（第二個頁面用到時）
