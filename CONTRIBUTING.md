# 參與《冊頁》

```sh
git clone https://github.com/NEMO-Bio/FolioMD.git
cd FolioMD
npm ci
npm run dev
```

使用 Node.js 22.13 或更新版本。內置範例位於 `public/examples/`。提交前請執行 `npm test` 和 `npm run build`。與瀏覽器、匯出、CLI 或 MCP 相關的更動，可在裝有 Google Chrome 的環境執行 `npm run test:e2e`。

## 開發約定

- 可視區塊編輯使用原文的 UTF-16 字元範圍局部替換。新增編輯功能時，請測試 CRLF、BOM、行尾空白和鄰近區塊的保真。
- 中西文留白、表格排序與標記屬於顯示層。保留其對應的 Markdown 原文。
- 朱批與審閱結果獨立於原稿。回寫需要明確操作，並處理磁碟版本衝突。
- 上傳最小重現文件前請移除私人資料。本機工作區介面依賴回環地址、來源校驗及登入階段或本機令牌。GitHub Pages 發佈瀏覽器介面。

## 配色提案

參考 [素宣御批](./presets/song-imperial.json)，提出色值與一張含正文、三線表及朱批的截圖。內建色譜由 [papers.ts](./src/core/papers.ts) 管理。色譜面板可以試色與複製 CSS，配方資料可作為提交提案的參考。

[回報問題或提出配色](https://github.com/NEMO-Bio/FolioMD/issues/new/choose)
