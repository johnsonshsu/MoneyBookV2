# 04: 編輯與刪除收支紀錄

**Parent:** `docs/spec.md`

**Blocked by:** 02

**Status:** ready-for-agent

**What to build:** 使用者從清單點進一筆收支紀錄（或直接開啟帶 `?id=` 的網址）時，可以修改任何欄位或刪除它。

- [ ] 記一筆頁網址帶 `?id=rec...` 時為編輯模式，載入該筆資料
- [ ] 可修改任何欄位，驗證規則與新增相同
- [ ] 修改類型時清空分類（必須重選）與付款方式
- [ ] 若該筆使用的分類已停用，分類選單仍保留它並標示「（已停用）」
- [ ] 更新時只傳送有變更的欄位（PATCH）
- [ ] 有刪除按鈕，刪除前以 Bootstrap Modal 確認，不使用瀏覽器 confirm；刪除後回到首頁並提示
- [ ] 網址中的收支紀錄不存在時，顯示清楚的錯誤提示
- [ ] Airtable 存取模組提供 `getEntry`、`updateEntry`、`deleteEntry`
- [ ] `node --test` 涵蓋：編輯時下拉選項保留並標示已停用分類、`updateEntry` 只送變更欄位、`deleteEntry` 的請求、找不到紀錄時的錯誤
- [ ] 在 Browser 面板驗證：修改後 Airtable 資料正確、改類型時欄位清空、刪除確認與刪除結果正確（只用自己新增的測試資料，不刪除既有資料）
