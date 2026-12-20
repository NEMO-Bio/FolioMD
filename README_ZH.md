<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.svg">
    <img src="./assets/logo-light.svg" alt="冊頁方印" width="84">
  </picture>
</p>

# 冊頁 · FolioMD

**Markdown，本該如此好讀。**

給 AI 時代的賽博批奏折工作臺。把 Agent 寫的方案或實驗記錄放上案頭，核對正文與圖表，落下朱批，確認後再準奏或發回重擬。

[線上開卷](https://nemo-bio.github.io/FolioMD/?example=review) · [English](./README.md) · [下載版本](https://github.com/NEMO-Bio/FolioMD/releases) · [MIT 授權](./LICENSE)

![冊頁審閱畫面](./assets/social-preview.jpg)

## 批閱一份文稿

1. **展卷**。將 Markdown 或含圖文件夾拖進瀏覽器。用「綱要」「圖錄」「表譜」定位證據與數值。
2. **落批**。選文字或右鍵點表格儲存格，留下「著明白回奏」「何出此言？」等短籤，再補上你的問題。
3. **親改**。在「開發」裡對照原文與預覽，或直接改一格數字。區塊編輯使用原文位置局部替換，審閱清單列出差異。
4. **定稿**。蓋「準」確認版本，或「發回重擬」交回行號、原文、批註和差異。線上版可以複製意見，本機 MCP 客戶端可以按審閱 ID 取回本輪結果。
5. **流轉**。匯出 Markdown、離線 HTML 或圖文摘頁。紙墨色譜提供八套配色，首次從「素宣松煙」開卷。

![從落批到發回重擬](./assets/demo-preview.gif)

## 本機使用

[線上示範](https://nemo-bio.github.io/FolioMD/)可直接閱讀、編輯、落批及下載。原地回寫、目錄監聽與 MCP 接入由本機服務提供。

安裝 Node.js 22.13 或更新版本後執行：

```sh
git clone https://github.com/NEMO-Bio/FolioMD.git
cd FolioMD
npm ci
npm run build
npm start
```

打開[本機工作臺](http://127.0.0.1:4320)。使用 macOS 時，也可解壓發行包再雙擊「启动 FolioMD.command」。

```sh
# 呈遞本機 Markdown
npm run foliomd -- ./PLAN.md

# 產生 MCP 客戶端設定
npm run foliomd -- config --root /absolute/path/to/project
```

[使用指南](./docs/GUIDE.md) · [MCP 與 CLI](./docs/REVIEW.md) · [架構文件](./SPEC.md) · [紙墨配方](./presets/) · [貢獻指南](./CONTRIBUTING.md)
