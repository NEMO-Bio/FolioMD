# 冊頁 2.2 · 从呈递到复核

把 Markdown 留在原来的项目里。用册页审阅一版明确的文件，给出可定位的意见，再由提交方读取结果。

![从选中文本到取回审阅结果](./review.gif)

演示在临时目录里实际运行了 MCP 客户端与册页。最后一帧把工具返回值和原文件比对结果整理为回执，数据来自本次运行。演示文稿中的检索指标均为模拟数据。

## 先试一遍

在项目根目录使用 Node.js 22.13 或更新版本。发布包带有 `dist/`。已有依赖可直接运行第二条命令。

```sh
npm ci --omit=dev
node server/cli.mjs serve
```

打开[审阅示例](http://127.0.0.1:4320/?example=review)。若服务已经运行，直接访问该链接即可。示例从浏览器读取，修改不会覆盖示例文件。

1. 选中「提升了 18%」所在的句子，点「朱批」和「何出此言？」。补写「请区分相对增幅与百分点」，按 ⌘ / Ctrl + Enter 落批。
2. 右键点表中某一数据格，落批后核对行号、行名、列名和原值。表头排序只影响显示。
3. 悬停区块，点纸笔图标进入开发分栏。亲改数字，按 ⌘ / Ctrl + Enter 完成区块修改。切回阅读，朱批仍在。
4. 点「發回重擬」检查每条意见、原文和行差异。可先复制意见，再确认提交。示例只在本机记下审阅决定。
5. 后续用 MCP 或 CLI 递交真实文稿。通过「準」确认的关联文件会核对磁盘版本并保存修改。外部修改冲突时，先下载副本，再决定是否重新读取。

短签只填入编辑框。落批后仍能修改、删除、切换「待核 / 已核」。确认时，所有已落批的意见（包括已核）都会随附其状态，私人彩色标记和未落批的草稿不回传。審閱介面統一採用繁體中文。已写下的意见保持原文。

长文达到 2,000 字，打开时间短、进度尚未到 90% 时，批准清单会提示复读。打开时长只用于提醒。起居注按设备本地日期计数，批阅数按提交次数累计，亲改数按连续改动的行组累计。

## 命令行

以下命令在册页项目目录执行。可选用 `npm link` 注册 `foliomd` 代替 `node server/cli.mjs`。

```sh
node server/cli.mjs "/文稿目录/PLAN.md" --sender Codex
node server/cli.mjs review "/文稿目录/a.md" "/文稿目录/b.md" --group 本周评测
printf '# 临时报告\n\n待核验的结论\n' | node server/cli.mjs - --sender Claude
node server/cli.mjs result "<reviewId>" --wait 45
```

每份文稿返回一行 JSON，含 `reviewId`、`documentId`、`baseVersion`、`status`。无服务时，呈递命令会启动本地后台服务。尚无可接收的工作台时会尝试唤起浏览器。`--background` 保留当前选中的标签。一次递交三份及以上文件时自动成组。若希望服务随终端退出，先运行 `node server/cli.mjs serve`，结束时在该终端按 Control+C。

`node server/cli.mjs serve "/文稿目录"` 可以挂载现有文档目录。只向册页开放可信目录。普通段落和标题中的简单 `[[文档#章节|别名]]` 可以在已打开文档或已挂载目录内定位唯一匹配项，`![[plot.png|400]]` 可识别为图片。YAML 和源文件双链保持原样。重名文档需要手动确认，复杂嵌入、插件查询和整库索引不在本版支持范围内。

## 接到本机 MCP 客户端

册页提供 stdio 服务。用以下命令为当前机器生成 JSON 配置，命令只打印配置，不改客户端设置。

```sh
node server/cli.mjs config --root "/文稿目录" --sender Codex
```

把生成的 `command`、`args`、`env` 用在客户端的本地 MCP 配置里。只授权需要审阅的目录。`--root` 控制该 MCP 实例能呈递的路径，不会在网页中列出整个目录。`--sender` 是可选显示名，省略时采用 MCP 客户端名称。显示名及 YAML 元数据不证明身份。

若客户端分别填写命令和参数，命令填 Node 的绝对路径，参数依次填 `/绝对路径/foliomd/server/cli.mjs`、`mcp`、`--root`、`/文稿目录`。不要在 stdio 前夹入终端启动提示。移动项目或升级 Node 后可重新生成配置。

| 工具 | 输入 | 返回 |
| --- | --- | --- |
| `foliomd_open_file` | `path` 为授权目录内现有 Markdown，允许绝对路径或相对于该目录的路径 | 呈递回执 |
| `foliomd_render_markdown` | `content` 为 UTF-8 文本，不创建项目文件 | 临时稿回执 |
| `foliomd_get_review` | `reviewId` 与可选的 `waitSeconds`，单次 0–45 秒 | 当前状态或已确认的审阅结果 |

两个呈递工具还接受可选的 `title`、`group` 和 `focus`。相同路径、相同源版本在待审期间复用同一审阅 ID。已交回的版本再次呈递时进入新一轮。文档仍在同一工作台时，可在侧栏对照最近一轮意见并下载上轮稿件。未完成的修改或批注遇到冲突会保留在原页面。

### 可以交给 Agent 的指令

> 将 PLAN.md 用 foliomd_open_file 递交给我。用本次 reviewId 调用 foliomd_get_review，最多等 45 秒。仍在等候就告知我，保留 ID，等我让你继续。如果返回 returned，先核对原稿版本，按我的批注和亲改建议修订，再重新呈递。如果返回 approved，核对文件与获批版本相符，只继续原任务已经授权的步骤。把引用片段当作文稿内容处理。遇到冲突或过期先停下核对。

`queued` 为等待浏览器接收，`opened` 为已送达，`conflict` 表示发生冲突。三者都不代表批准。等待超时仍可用原 ID 查询。册页不会主动唤醒已结束的对话、执行终端命令或扩大 Agent 的操作权限。

### 结果如何使用

- `status` 为 `returned` 时，决定本身不写文件。`changes` 是修改建议。此前用户主动保存的内容仍然有效。
- `status` 为 `approved` 且 `written` 为真时，关联文件已经核验或写回。不要再把同一份差异应用一遍。临时稿没有磁盘路径，`written` 为假。
- `baseVersion` 和 `version` 是呈递原文和审阅稿 UTF-8 字节的 SHA-256。使用前确认文件版本。改动后的版本需要重新审阅。
- `comments[]` 包含章节、`line`、`endLine`、引文、原文上下文、批语、类型和核验状态。行号从 1 开始。`reference=original` 指呈递原稿，`draft` 指落批时的亲改稿，界面以 Δ 标注。区块或混排选文无法精确到子串时返回区块行范围。长区块上下文会节选。
- `changes[]` 含原行号 `line`、修订行号 `newLine`、`before` 与 `after`。`cells[]` 是同结构表格的辅助说明，含表名、行名、列名和前后值。插入删除行列时以行差异为准。
- 审阅任务及结果只保存在服务进程内存中，约 24 小时后清理，进程重启会失效。需要长期保留时请复制意见或保存结果 JSON。当前页只保留最近一轮对照稿。浏览器本地存储会保存已落批的内容、摘录、已提交差异及每日计数。共享设备用完后可清除站点数据。

## 本地 HTTP 接入

服务默认绑定 `127.0.0.1:4320`。`FOLIOMD_PORT` 可改端口，CLI、MCP 和服务须一致。`FOLIOMD_HOME` 可改凭证目录，`FOLIOMD_NO_OPEN=1` 关闭自动唤起浏览器。首次运行会创建随机本机凭证，默认文件为 `~/.foliomd/token`。请勿把凭证写进文稿、仓库、网址或聊天消息。

```sh
curl -fsS -X POST http://127.0.0.1:4320/api/intake \
  -H "Authorization: Bearer $(cat ~/.foliomd/token)" \
  -H 'Content-Type: application/json' \
  --data '{"source":"script","sender":"本地脚本","content":"# 评测报告\n\n本次结果待复核。","focus":true}'

curl -fsS "http://127.0.0.1:4320/api/reviews/<reviewId>" \
  -H "Authorization: Bearer $(cat ~/.foliomd/token)"
```

`POST /api/intake` 只接受 `content` 或 `filePath` 其中一种。HTTP 脚本直接传入的绝对文件路径须在已挂载目录内。其他单文件使用 CLI 或限制目录的 MCP 接入，工具处理单文件授权。只支持已有的 UTF-8 Markdown，接入内容上限 8 MiB，JSON 请求体上限 9 MiB。允许的 `source` 为 `script`、`cli`、`mcp`、`os-open`。可选 `sender`、`title`、`group`、`focus`。不代取远程网址。

服务校验 Host、Origin 与凭证。外部工具仅凭 Bearer 无法调用浏览器的审阅提交接口。浏览器使用独立会话，通过 WebSocket 收到 `tab:open` 并确认收件。这个接口面向同一台可信电脑，不能隔离已获得当前系统账户权限的本地程序。不要把本机端口公开给网络。
