# 04: 編輯與刪除收支紀錄

**Parent:** `docs/spec.md`

**Blocked by:** 02

**Status:** ready-for-agent

**What to build:** 使用者從清單點進一筆收支紀錄（或直接開啟帶 `?id=` 的網址）時，可以修改任何欄位或刪除它。

- [x] 記一筆頁網址帶 `?id=rec...` 時為編輯模式，載入該筆資料
- [x] 可修改任何欄位，驗證規則與新增相同
- [x] 修改類型時清空分類（必須重選）與付款方式
- [x] 若該筆使用的分類已停用，分類選單仍保留它並標示「（已停用）」（以替換分類回應的方式驗證，未實際停用 Airtable 中的分類）
- [x] 更新時只傳送有變更的欄位（PATCH）
- [x] 有刪除按鈕，刪除前以 Bootstrap Modal 確認，不使用瀏覽器 confirm；刪除後回到首頁並提示
- [x] 網址中的收支紀錄不存在時，顯示清楚的錯誤提示
- [x] Airtable 存取模組提供 `getEntry`、`updateEntry`、`deleteEntry`
- [x] `node --test` 涵蓋：編輯時下拉選項保留並標示已停用分類、`updateEntry` 只送變更欄位、`deleteEntry` 的請求、找不到紀錄時的錯誤
- [x] 在 Browser 面板驗證：修改後 Airtable 資料正確、改類型時欄位清空、刪除確認與刪除結果正確（只用自己新增的測試資料，不刪除既有資料）

## Comments

### 2026-12-01 實作完成
- 測試：`node --test` 共 54 項全部通過（收支規則模組 32 項、Airtable 存取模組 22 項）
- Browser 面板已驗證（讀取使用真實 Airtable；PATCH、DELETE 以替換 fetch 攔截，只記錄不送出）：
  - 從首頁點「交通 30」進入編輯模式：標題、欄位、刪除按鈕正確
  - 改金額 35、付款方式悠遊卡 → PATCH 只含 `Amount`、`PaymentMethod`
  - 改成收入 → 分類清空、付款方式清空並隱藏；選薪資存檔 → PATCH 含 `Type`、`Category`、`PaymentMethod: null`
  - 刪除 → Modal 確認 → DELETE `Entries/rec...` → 回到首頁並顯示「已刪除收支紀錄」；取消可正常關閉 Modal
  - 不存在的 ID 顯示「找不到這筆收支紀錄」，表單不顯示
  - 以替換分類回應驗證「交通（已停用）」的選單標示
  - 事後確認 Airtable 的 3 筆收支紀錄與 12 個分類皆未被改動
- 實際寫入 Airtable 的驗證：當時尚未進行，見下方 2026-12-01 補充驗證
- 實作時發現：
  - 本機 `npx serve` 的 clean URL 轉址會丟掉 `?id=` 參數；經使用者同意新增 `.claude/serve.json`（關閉 cleanUrls、`/` 改寫到 index.html、關閉目錄清單），`.claude/launch.json` 改用該設定，並改用 3001 埠避開瀏覽器快取的 301 轉址
  - Airtable 對格式正確但不存在的記錄 ID 回傳 403 `INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND`（不是 404）；讀取單筆時改視為找不到，並寫入 `docs/spec.md`
- 決定：新增收支紀錄時不可使用已停用的分類（ticket 02 延後的決定），編輯時可保留原本的已停用分類
- Code review 後的修正：
  - 403 視為找不到只限讀取單筆（getEntry）；更新、刪除的 403 仍視為 Token 無效（可能是唯讀 Token），並以明確的 `forbiddenMeansNotFound` 選項表達
  - `docs/spec.md` 的錯誤對應補上 404、網路錯誤與上述例外
  - 抽出 `entryPath`、`deleteModal`、`emptyAsNull`，entry.js 的 `keepCategoryId()` 改名為 `originalCategoryId()`
- 保留未改：欄位對應分散在 airtable.js 與 rules.js 共六處，之後新增欄位時再考慮合併為一張對照表

### 2026-12-01 補充驗證：實際寫入 Airtable（經使用者同意）
- 以記一筆頁新增一筆測試資料：支出、其他、99、備註「待刪除測試」（`recRMVz8265M8P2wk`）
- 編輯為金額 120、付款方式現金並存檔 → Airtable 中為 120、現金
- 改成收入並選收入的「其他」存檔 → Airtable 中類型為 Income、分類為收入的「其他」、付款方式已清空
- 以刪除按鈕與 Modal 確認刪除 → 回到首頁顯示「已刪除收支紀錄」；Airtable 中已無這筆，原本 3 筆測試資料未受影響
