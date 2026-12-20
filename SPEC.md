# FolioMD 产品需求与系统架构开发文档（SPEC v1.0）

> **文档说明**：`FolioMD` 为本项目暂定代号（开发与开源时可自由替换）。本文档可直接作为 `SPEC.md` 置于代码仓库根目录，用于指导架构搭建与 Coding Agent 分阶段开发。

---

## 1. 项目背景与核心出发点

### 1.1 问题本质：生产与消费的格式错位

随着大模型与 AI Agent 深度融入科研、软件开发和知识写作工作流，**Markdown（`.md`）已经成为 AI 时代的通用文本交换协议**——它 Token 密度高、结构清晰、天然适配 Git 版本控制，并且能无缝喂给下一个 Agent 继续处理。

但面向人类阅读与二次思考时，现有工具链存在明显断层：

* **原始 Markdown 与传统预览器只做「排版渲染」，不做「认知渲染」**：Agent 极易生成高密度、长篇幅、夹杂宽表格与大段代码的「文本墙」，在线性信息流中阅读疲劳度极高。
* **转 PDF / Word 破坏工作流**：许多用户习惯让 AI 导出 PDF 或 Word 来换取视觉舒适度，但这带来了严重副作用——生成链路慢、硬分页腰斩表格与公式、无法无损回写与二次编辑，改完后难以重新交回给 Agent 或代码仓库。

### 1.2 核心出发点与产品定位

构建一个**本地优先（Local-First）、无损可编辑、面向 Agent 产物的可视化 Markdown 阅读与资产提取工作台**。

核心思路是「存储层与视觉投影层彻底解耦」：

* **底层死守纯 Markdown**：绝不发明私有格式，绝不擅自重写未修改的文本，保证导出的文件 100% 适配程序员、Git 与其他 Agent。
* **表层做到期刊级视觉与交互**：将输入的一个或多个 `.md` 文件在毫秒级转化为高颜值、低噪、中英文混排精致的阅读界面，并提供左右对照修改、图表一键抽离归档等高频实用能力。
* **先本地网页跑通，再开源插件化**：优先以「现代 Web 前端 + 轻量本地后端」快速验证体验；核心解析与渲染层从第一天起保持解耦，方便后续在 GitHub 开源并允许社区接入自定义视图或打包为 IDE/浏览器插件。

---

## 2. 用户画像与竞品调研

### 2.1 目标客户画像（核心种子用户）

| 用户群体 | 典型日常文档 | 核心痛点 | 核心诉求（付费/留存动因） |
| --- | --- | --- | --- |
| **科研与数据分析人员**<br>

<br>（硕博生、研究员、计算科学/生信/量化从业者） | 文献精读笔记、Agent 生成的实验总结、模型评测报告、含大量数学公式与结果表的分析日志 | 1. 宽数据表在普通预览里严重挤压换行<br>

<br>2. 图表与图注散落在长文中，做汇报/写论文时翻找费力<br>

<br>3. 导出 PDF 容易跨页截断图表且不可微调 | **学术期刊网页版质感**（如 *Nature* / *Cell* 官网）+ **右侧图片/图注与表格一键索引** + 公式与数字表格精准对齐 |
| **AI 重度开发者与 Vibe Coder**<br>

<br>（高频使用 CLI Agent、IDE Agent 的工程师） | `PLAN.md`、`SPEC.md`、架构设计 RFC、代码审查报告、Benchmark 对比日志 | 1. 文本墙里夹杂超长代码块与终端日志，抓不住重点<br>

<br>2. 必须随时核对 Agent 源码细节，有强烈的「Diff 洁癖」，痛恨编辑器保存时把整篇格式改乱 | **左右源码对照** + 超长代码块自动折叠与优雅高亮 + **严格无损修改导出**（未改之处一字不动） |
| **深度写作与行业研究者**<br>

<br>（技术专栏/科普作者、咨询、产品经理） | 深度调研报告、竞品对比矩阵、多轮 AI 协作初稿 | 1. 中英文混排视觉杂乱、行宽不合理，审稿易漏逻辑硬伤<br>

<br>2. 贴到飞书/Notion 后丢格式，改完难以无损拷回本地继续让 AI 润色 | **打开即惊艳的沉浸式排版** + 顺手在阅读视图里直接微调文字与表格 + 一键提取文内数据表与配图素材 |

### 2.2 现有替代方案调研与差异化切入点

| 现有方案 | 代表产品 | 在 Agent 协作场景下的局限性 | FolioMD 的差异化破局点 |
| --- | --- | --- | --- |
| **AI 转出 PDF / Word** | ChatGPT / Claude 导出、Pandoc | 流转慢；A4 硬分页切断宽表与代码；几乎无法二次编辑或无损回流给 Agent | 即丢即看（毫秒级）；流式宽屏阅读；可视化直改并无损导出 `.md` |
| **传统 Markdown 编辑器** | Typora、Obsidian、VS Code 内置预览 | 为「人手写短笔记」设计，线性堆砌缺乏降噪；无「全文表格/图片+图注统一资产抽屉」；中英文细节排版粗糙 | 专为「消费与微调 Agent 长文」设计；期刊级排版与独立图表资产索引 |
| **在线云端协作文档** | Notion、飞书文档 | 脱离本地文件系统与 Git；导入导出易丢公式和复杂表格；隐私与本地图片引用不便 | 本地优先，原生支持拖入本地目录与相对路径图片，零迁移成本 |
| **公众号排版工具** | mdnice 等在线工具 | 仅换皮无信息结构化；面向窄屏手机端；不支持多文件标签工作台、左右同步对照与表格直改 | 面向桌面端宽屏的「阅读—微调—思考」完整工作台 |

---

## 3. 核心设计哲学与视觉语言

1. **效率优先，功能克制**：拒绝堆砌笔记管理、双向链接、云同步等重功能。一切交互围绕「打开 → 舒服地看 → 顺手改准 → 拿走图表 → 无损导出」闭环展开。
2. **美观即降噪**：视觉语言参考 **Linear、Vercel 文档与 *Nature* 期刊网页版**——以克制的留白、清晰的字重层级、精准的中英文间距和柔和的边框分割线替代花哨装饰，让用户连续阅读数小时不疲劳。
3. **「外层绝对无损 + 内层分类型最佳交互」**：
* 底层以 Markdown AST 区块（Block）及源码行号为锚点，未编辑的区块字节级原封不动。
* 当用户点击某一区块修改时，按内容类型提供最顺手的交互外壳（正文支持平滑切换轻量富文本，表格提供单元格可视化直改，代码/公式保持带高亮纯源码），且进入编辑态时做到**零布局跳动（Zero Layout Shift）**。


4. **永远保留「源码逃生舱」**：随时一键展开左侧原始 Markdown 源码，双向联动高亮，给开发者和科研人员 100% 的掌控感与安全感。

---

## 4. 产品功能详细规格（V1 MVP）

### 4.1 浏览器式多标签工作台与文件接入

* **顶部多标签栏（Tab Bar）**：
* 支持同时打开多个文档（文档 1、2、3、4…），标签页支持切换、关闭、显示未保存状态圆点（Dirty Indicator）及后台解析进度态（轻量 Spinner/骨架屏）。
* 每个标签页独立维护自己的滚动位置、视图模式（阅读 / 左右对照）、编辑撤销栈（Undo/Redo）及右侧抽屉状态。


* **多通道极速导入**：
* **单文件 / 多文件导入**：支持拖拽一个或多个 `.md` 文件、点击按钮选择文件、或直接新建空白文档粘贴 Markdown 文本。
* **含图文件夹导入**：支持直接拖入包含 `.md` 和 `./images/`、`./figures/` 的本地目录，自动建立虚拟资源映射表，确保相对路径图片（如 `![fig](./plots/roc.png)`）正确显示。
* **轻量后台解析队列**：大文件（如 10,000+ 字或含数十张表/代码块）放入 Web Worker 或后台管线异步解析，不阻塞主线程切换其他标签页。



### 4.2 期刊级视觉排版与中英文混排引擎

* **非侵入式「盘古之白」（视觉自动留白）**：
* 中文字符与英文/数字之间自动插入约 `0.2em–0.25em` 的视觉间距。
* **硬约束**：仅在渲染层通过 CSS（`text-autospace: normal`）与自定义 Rehype 文本节点包装实现，**绝不往原始 `.md` 文本中插入真实空格字符**。


* **中英文字体栈精准配对**：
* 正文：西文/数字优先 `Inter` / `IBM Plex Sans`，中文优先 `PingFang SC` / `Hiragino Sans GB` / `Noto Sans SC`，通过 `@font-face` 的 `size-adjust` 对齐中西文视觉基线与字高。
* 代码与等宽数字：优先 `JetBrains Mono` / `Fira Code` / `SF Mono`。


* **舒适阅读尺度与主题**：
* 纯阅读模式下正文区居中且最大宽度锁定在 `70ch–76ch`（约 760px–820px），正文行高 `1.8`，标题与段落间距严格成比例；宽表格、大图和代码块允许适度突破正文栏宽（Breakout Container）以获得更大视野。
* 提供两套高完成度主题：**暖纸亮色（Paper Light，默认，微暖米白护眼底色）** 与 **深邃暗色（Obsidian Dark，低对比度柔和暗色）**。


* **科学文档增强渲染**：
* 原生支持 **KaTeX** 行内公式（`$...$`）与块级公式（`$$...$$`）。
* 原生支持 **Mermaid** 图表渲染（流程图、时序图、状态图等），并支持点击放大查看。
* 支持 Callout / Admonition 提示块（如 GitHub 风格的 `[!NOTE]`、`[!TIP]`、`[!WARNING]`）美观渲染。



### 4.3 高级代码块与统一规范表格

* **高级代码块预览**：
* 使用 **Shiki** 引擎（VS Code 同源 TextMate 高亮），随亮/暗主题自动切换高质感代码配色。
* 顶部精简信息栏：左侧展示语言标签（及可选文件名），右侧集成三个快捷按钮：
1. **自动换行 / 横向滚动切换**（长命令与日志一键换行，对齐代码一键恢复滚动）。
2. **一键复制**（带成功反馈）。
3. **折叠 / 展开**（行数超过阈值如 35 行时默认温和折叠底部并显示渐变遮罩与总行数，点击展开）。




* **统一规范的现代学术表格**：
* 自动接管所有 Markdown 表格，统一渲染为干净利落的现代期刊风格（默认极细横向分割线，可选经典三线表样式，去除杂乱竖线）。
* **交互增强**：宽表支持丝滑横向滚动且不撑破整体布局；长表支持表头吸顶（Sticky Header）；自动检测纯数值列，应用 `font-variant-numeric: tabular-nums`（等宽数字）并右对齐，方便快速纵向扫读指标；支持点击表头按列临时排序（仅视图层，不篡改原文）。



### 4.4 「左右对照」与「区块无损 + 分类型可视化修改」

* **双视图一键切换**：
* **沉浸阅读模式**：居中单栏精排阅读，聚焦思考。
* **左右对照模式（Split View）**：左侧为 **CodeMirror 6** 源码编辑器（带 Markdown 语法高亮与行号），右侧为可视化精排视图，支持可拖拽调整分栏比例与双向滚动同步。


* **区块联动与无损就地编辑**：
* **定位联动**：鼠标悬停或点击右侧任意区块，左侧源码自动滚动并柔和高亮对应行范围；在左侧编辑代码时，右侧实时防抖刷新。
* **按区块类型定制可视化编辑态（右侧直接修改）**：
1. **表格区块（V1 首推亮点）**：点击表格右上角「编辑」或双击单元格，原地进入轻量电子表格模式——点击单元格直接改文字、按 `Tab` 跳转下一格、点击行列边缘 `+` / `-` 按钮增删行列与设置对齐方式；失焦或按 `Cmd/Ctrl + Enter` 后，仅将该表序列化为对齐规范的 Markdown 表格并精准替换源码对应行。
2. **正文 / 标题 / 列表 / 引用区块**：双击进入原地零跳动编辑。**阶段 A** 提供样式与阅读态像素级一致的无框内联编辑（高效稳定）；**阶段 B** 升级为轻量类 Word 富文本浮窗（选中文字弹出加粗、斜体、行内代码、链接快捷条），保存时仅局部转回标准 Markdown 写回对应行。
3. **代码块与数学公式区块**：点击编辑原地切换为带行号/高亮的纯文本微调框，防止富文本破坏代码缩进或 LaTeX 转义符。




* **绝对无损导出（核心底线）**：
* **导出 `.md`**：下载或直接保存回本地文件。未触碰过的任何段落、空行、Frontmatter、HTML 注释和特殊语法 100% 字节级原样保留。
* **预留导出入口（V1.5/V2）**：顶部导出菜单预留「导出高清 PDF（基于浏览器精准打印样式 `@media print`）」与「导出单文件自包含 HTML」扩展位。



### 4.5 期刊式右侧资产抽屉（Journal Asset Drawer）

借鉴顶级学术期刊网页右侧边栏设计，支持一键展开/收起，内含三个高频功能标签页：

1. **大纲（Outline）**：自动提取 `H1–H4` 层级目录，随正文滚动高亮当前所在章节，点击平滑跳转。
2. **图片与图注画廊（Figures）**：
* 自动聚合全文所有图片（含 Mermaid 图表）及其智能配对的**图注（Caption）**，以整洁的卡片缩略图流展示。
* 点击任意卡片弹出**高清灯箱（Lightbox）**，支持滚轮缩放、拖拽平移、查看完整图注、一键下载单张图片，以及「定位到正文」快捷按钮。


3. **表格资产库（Tables）**：
* 自动汇总全文所有数据表，自动提取表前最近的标题或「表 X / Table X」说明作为表名。
* 点击可弹出居中宽屏视图无干扰查看大表；每张表提供**一键复制为 Markdown / CSV / Excel 可直接粘贴格式（TSV）**，并支持点击跳转回正文上下文。



---

## 5. 系统架构与核心技术设计

### 5.1 推荐技术栈选型

选择当前生态最成熟、Coding Agent 编写准确率与审美上限最高的技术栈：

| 层级 | 技术选型 | 选型理由 |
| --- | --- | --- |
| **前端框架** | `React 19 / 18` + `TypeScript` + `Vite` | 开发热更新极快，类型系统约束清晰，最利于 Vibe Coding 控稳质量 |
| **样式与 UI 基础** | `Tailwind CSS` + `Radix UI`（Dialog/Tabs/Tooltip）+ `Lucide Icons` | 极易调出 Linear / 期刊级克制审美，无障碍交互稳健 |
| **状态管理** | `Zustand` | 轻量、无样板代码，极适合管理多标签文档状态、视图模式与历史栈 |
| **Markdown 解析管线** | `unified` + `remark-parse` + `remark-gfm` + `remark-math` + `remark-frontmatter` + `rehype` | 标准 AST 生态，天然携带精确的 `position`（行号与字符偏移量），且易于插件化扩展 |
| **代码与公式渲染** | `Shiki` + `KaTeX` + `Mermaid` | IDE 级高亮质感与专业学术公式、图表支持 |
| **源码编辑器** | `CodeMirror 6` (`@codemirror/lang-markdown`) | 体积轻、性能极强，方便实现行范围高亮与外部状态同步 |
| **局部富文本（阶段 B）** | `TipTap`（精简扩展集）或 `Milkdown` | 仅挂载于单个正在编辑的文本区块内，不接管整篇文档，兼顾类 Word 手感与全局无损 |
| **轻量本地后端（可选增强层）** | `Node.js (Fastify)` 或 `Python (FastAPI)` | 推荐优先用 **Node.js (Fastify + TypeScript)** 与前端共享类型定义；若计划后续无缝接入 Python 科研脚本/本地模型，则选 **FastAPI** |

> **运行模式设计（双模兼容）**：
> * **模式 1（纯前端零部署模式）**：直接启动前端网页即可使用。拖入单文件或整个含图文件夹时，通过浏览器 `File API` + `URL.createObjectURL` 解析展示本地图片，修改后通过浏览器下载导出无损 `.md`。
> * **模式 2（本地工作区模式，接入轻量后端）**：通过 CLI 命令（如 `foliomd ./docs`）启动本地服务，后端提供：① 本地硬盘任意路径安全读写（支持 `Cmd+S` 直接原地保存）；② 同目录相对路径图片静态代理；③ `chokidar` / `watchdog` 目录监听 + WebSocket 热更新（当外部 Coding Agent 改写 `.md` 时网页自动刷新）。
>
>

### 5.2 核心工程机制与数据结构

#### 1. 区块级 AST 索引与数据模型（核心契约）

所有前端渲染、左右对照定位、右侧资产抽屉与无损编辑，全部围绕统一的文档状态模型流转：

```typescript
export type BlockType =
  | 'frontmatter'
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'blockquote'
  | 'table'
  | 'code'
  | 'math'
  | 'figure'      // 经过图注配对合成的图文区块
  | 'thematicBreak'
  | 'html'
  | 'unknown';

export interface SourcePosition {
  startLine: number;     // 1-indexed，用于 CodeMirror 行高亮
  endLine: number;       // 1-indexed
  startOffset: number;   // 0-indexed 字符偏移量，用于无损切片替换
  endOffset: number;     // 0-indexed
}

export interface DocumentBlock {
  id: string;            // 稳定区块 ID（基于类型 + 序号/内容哈希）
  type: BlockType;
  position: SourcePosition;
  rawMarkdown: string;   // 该区块在原文件中的原始字节切片
  astNode: unknown;      // 对应的 mdast 节点，供渲染组件使用
}

export interface ExtractedFigure {
  id: string;
  blockId: string;       // 关联的正文区块 ID，用于点击跳转
  index: number;         // 自动编号：1, 2, 3...
  src: string;           // 原始路径或 URL
  resolvedSrc: string;   // 经本地目录映射或后端代理后的可渲染 URL
  alt: string;
  caption: string;       // 识别出的完整图注文本
  captionSource: 'figcaption' | 'adjacent_line' | 'alt' | 'none';
}

export interface ExtractedTable {
  id: string;
  blockId: string;
  index: number;
  title: string;         // 从最近前置标题或表注提取的名称
  headers: string[];
  alignments: Array<'left' | 'center' | 'right' | null>;
  rows: string[][];
}

export interface TabDocument {
  id: string;
  title: string;
  filePath?: string;     // 本地后端模式下的绝对路径
  rawContent: string;    // 唯一真理源（Single Source of Truth）
  eol: '\n' | '\r\n';    // 记录原文件换行符，导出时原样恢复
  isDirty: boolean;
  parseStatus: 'idle' | 'parsing' | 'ready' | 'error';
  blocks: DocumentBlock[];
  headings: Array<{ id: string; depth: number; text: string; blockId: string }>;
  figures: ExtractedFigure[];
  tables: ExtractedTable[];
  assetMap: Record<string, string>; // 相对路径 -> ObjectURL 或后端静态路径
}

```

#### 2. 绝对无损 Patch 引擎（Lossless Patch Engine）

严禁使用「整篇 AST 重新 stringify」的方式保存文档。修改任意区块时，统一调用以下纯函数更新 `rawContent`：

```typescript
export function applyBlockPatch(
  rawContent: string,
  position: SourcePosition,
  newBlockMarkdown: string
): string {
  const before = rawContent.slice(0, position.startOffset);
  const after = rawContent.slice(position.endOffset);
  // 保持末尾换行风格一致，避免吞掉或凭空多出空行
  const normalizedReplacement = newBlockMarkdown.replace(/\r?\n$/, '');
  return before + normalizedReplacement + after;
}

```

每次 Patch 完成后：

1. 将旧 `rawContent` 压入该标签页的撤销栈（Undo Stack）。
2. 增量触发 AST 解析管线刷新 `blocks`、`figures`、`tables` 与 `headings`。
3. 左侧 CodeMirror 仅替换对应范围的文本（保留光标与折叠状态）。

#### 3. 图片与图注自动配对算法（确定性规则）

在解析顶级 AST 节点序列时，按优先级执行以下配对规则，把孤立图片与图注合并为统一的 `figure` 区块（合并后的 `SourcePosition` 覆盖图片行与图注行）：

1. **HTML `<figure>` 标签**：直接解析内部图片标签与 `<figcaption>` 文本。
2. **紧邻下一行图注匹配**：当段落仅包含一张图片，且紧随其后的下一个段落满足以下任意特征时，自动配对为图注：
* 整段为斜体（`*...*` 或 `_..._`）且长度小于 300 字符；
* 文本以常见图注前缀开头（正则匹配：`^(?:图|附图|Figure|Fig\.?|Scheme|Chart)\s*\d*[\s:：.\-—]`，忽略大小写）。


3. **Markdown `title` / `alt` 兜底**：若无紧邻说明段，优先取图片语法中的 title（`![alt](url "title")`），其次取非空且非文件名的 `alt` 文本。
4. **无图注标识**：仍收入右侧「图片画廊」，展示默认编号 `Figure N`，允许用户在图注区就地补充。

#### 4. 中英文视觉留白实现（零源文污染）

* 在渲染层的自定义 Rehype 插件（`rehype-cjk-spacing`）中，仅遍历非 `<code>`、`<pre>`、`<kbd>` 和非数学公式节点的纯文本节点。
* 在汉字与半角字母/数字交界处插入一个轻量的不可复制间隔节点（如 `<span class="cjk-gap" aria-hidden="true"></span>`，CSS 设置 `display: inline-block; width: 0.22em;`），同时为容器开启现代浏览器原生的 `text-autospace`。
* **效果**：视觉上拥有出版物级呼吸感，同时用户复制文本或导出 Markdown 时，不会凭空多出多余空格。

#### 5. 面向开源的插件化架构预留

为了让项目后续易于在 GitHub 开源供社区扩展，前端核心渲染层从 V1 开始采用**注册表模式（Registry Pattern）**：

* **`BlockRendererRegistry`**：将 `BlockType` 映射到对应的视图组件与编辑组件（如 `table` → `AcademicTableBlock`）。未来社区若想新增「交互式 CSV 绘图」「PDB 蛋白结构预览」「AI 摘要卡片」等自定义块，只需注册新组件，无需修改核心框架。
* **`AssetExtractorRegistry`**：抽屉标签页基于插件数组驱动，默认内置 `Outline`、`Figures`、`Tables` 三个模块，后续可无缝挂载 `Citations（参考文献）`、`Links（外链汇总）` 或 `Todo（待办提取）`。

### 5.3 推荐项目目录结构

```text
foliomd/
├── SPEC.md                          # 本文档
├── package.json
├── vite.config.ts
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── types/
│   │   └── document.ts              # 核心数据模型与插件接口定义
│   ├── core/
│   │   ├── parser/
│   │   │   ├── parseDocument.ts     # unified/remark 解析与区块切片主入口
│   │   │   ├── pairFigures.ts       # 图片与图注自动配对算法
│   │   │   ├── extractTables.ts     # 表格解析与结构化提取
│   │   │   └── rehypeCjkSpacing.ts  # 非侵入式中英文视觉留白插件
│   │   ├── patch/
│   │   │   ├── applyBlockPatch.ts   # 绝对无损切片替换引擎
│   │   │   └── serializeTable.ts    # 表格数据转标准对齐 Markdown
│   │   └── plugins/
│   │       └── registry.ts          # 区块渲染器与资产抽屉注册表
│   ├── store/
│   │   └── useWorkspaceStore.ts     # Zustand 多标签页与界面状态管理
│   ├── components/
│   │   ├── layout/
│   │   │   ├── TabBar.tsx           # 浏览器式多标签栏 + 导入/导出操作
│   │   │   ├── SplitWorkbench.tsx   # 阅读模式 / 左右对照容器
│   │   │   └── AssetDrawer.tsx      # 右侧期刊式抽屉（大纲/图片/表格）
│   │   ├── editor/
│   │   │   └── SourceEditor.tsx     # CodeMirror 6 源码区与行高亮联动
│   │   ├── blocks/
│   │   │   ├── BlockWrapper.tsx     # 统一样式容器、悬停定位与无损编辑态切换
│   │   │   ├── ProseBlock.tsx       # 正文/列表/引用展示与就地编辑
│   │   │   ├── AcademicTable.tsx    # 统一学术表格展示 + 单元格直改编辑器
│   │   │   ├── CodeBlock.tsx        # Shiki 高亮、换行切换、折叠与复制
│   │   │   ├── FigureBlock.tsx      # 学术插图 + 图注展示与灯箱触发
│   │   │   └── MathMermaidBlock.tsx # KaTeX 与 Mermaid 渲染
│   │   └── modals/
│   │       ├── FigureLightbox.tsx   # 图片高清缩放灯箱
│   │       └── TableModal.tsx       # 宽表沉浸弹窗与数据复制
│   └── styles/
│       ├── typography.css           # 字体栈、size-adjust、中英文排版与主题变量
│       └── print.css                # 预留高清 PDF 打印样式
└── server/                          # 可选轻量本地后端（Phase 5 引入）
    ├── index.ts                     # Fastify 本地服务入口
    ├── fileRoutes.ts                # 本地文件读写与相对路径图片静态代理
    └── watcher.ts                   # chokidar 文件监听与 WebSocket 热更新

```

---

## 6. 范围边界与版本演进路线

| 版本阶段 | 核心交付范围 | 明确暂不做（防止范围蔓延） |
| --- | --- | --- |
| **V1.0（核心闭环 MVP）** | 多标签工作台；单文件/多文件/含图文件夹导入；期刊级中英文排版；Shiki 代码块；统一学术表格；左右源码对照与双向联动；区块级无损编辑（表格单元格直改 + 文本内联直改）；右侧期刊式大纲/图片/表格抽屉；绝对无损导出 `.md` | 账号系统、云同步、知识库双链图谱、大模型 API 接入 |
| **V1.5（编辑手感与导出升级）** | 正文区块平滑升级为轻量类 Word 富文本编辑；一键导出高颜值 PDF 与单文件离线 HTML；表格支持一键导出 CSV / LaTeX 代码；本地轻量后端（CLI 启动 + 目录监听热更新） | 在线多人协同编辑 |
| **V2.0（开源生态与智能增强）** | 公开插件开发文档与 npm 核心渲染包；支持双版本/双模型输出 Diff 对比模式；可选接入本地/云端 LLM 实现「无图注自动生成图注」「长文语义卡片视图」；打包 VS Code / 浏览器扩展壳 | 强绑定单一商业模型服务 |

---

## 7. 面向 Coding Agent 的分步实施计划

为确保每一步架构可控、视觉与逻辑可独立验收，建议按以下 **6 个里程碑（Milestone）** 逐一派发给 Coding Agent 执行，完成并验收一个阶段后再推进下一个。

### Milestone 1：工程骨架、排版系统与核心解析管线

* **开发目标**：搭起 Vite + React + TypeScript + Tailwind 项目，跑通「输入 Markdown → 输出带精确 `SourcePosition` 的 `DocumentBlock[]`」引擎，并奠定整体视觉质感。
* **核心产出**：`types/document.ts`、`core/parser/parseDocument.ts`、`core/parser/rehypeCjkSpacing.ts`、`styles/typography.css`。
* **验收门槛**：准备一份包含中英文混排、多级标题、数学公式、长代码块、宽表格与多张图片的测试 `.md`；渲染后中英文间距舒适、无源文空格污染，亮/暗主题切换自然，且每个区块都能在控制台打印出准确的起止行号与 `startOffset/endOffset`。

### Milestone 2：高颜值专项区块渲染（代码、表格、插图与公式）

* **开发目标**：把最决定「一眼惊艳」的四个核心区块打磨到位。
* **核心产出**：`CodeBlock.tsx`（Shiki + 自动换行 + 超长折叠 + 复制）、`AcademicTable.tsx`（现代学术表样式 + 数字等宽右对齐 + 横向滚动 + 列排序）、`FigureBlock.tsx`（含 `pairFigures.ts` 自动图注配对）、`MathMermaidBlock.tsx`。
* **验收门槛**：测试文档里的 50 行代码默认折叠且切换换行丝滑；10 列宽表不撑破页面、数值列纵向对齐；紧跟图片的斜体说明或 `Fig. 1:` 段落自动合并成规范图注展示。

### Milestone 3：浏览器式多标签工作台与右侧期刊资产抽屉

* **开发目标**：建立完整的桌面工作台交互壳，实现多文件切换与「图片/表格一键整理提取」。
* **核心产出**：`useWorkspaceStore.ts`、`TabBar.tsx`、`AssetDrawer.tsx`、`FigureLightbox.tsx`、`TableModal.tsx`。
* **验收门槛**：支持一次性拖入 3 个以上 `.md` 文件或包含本地图片的文件夹，顶部标签栏流畅切换；右侧抽屉能完整列出全文大纲、所有图片+图注缩略图（点击可灯箱缩放并定位回正文）、所有表格（点击可一键复制为 TSV 粘贴进 Excel 完美分列）。

### Milestone 4：左右源码对照 + 绝对无损区块修改与导出

* **开发目标**：打通「看 → 改 → 无损导出」的完整闭环。
* **核心产出**：`SplitWorkbench.tsx`、`SourceEditor.tsx`（CodeMirror 6）、`BlockWrapper.tsx`、`applyBlockPatch.ts`、`serializeTable.ts`。
* **验收门槛**：
1. 左右分栏模式下，点击右侧任意段落/表格，左侧源码准确滚动并高亮对应行。
2. 在右侧直接修改某张表格的单元格或新增一行，左侧源码同步更新，点击导出 `.md` 后用 `git diff` 检查——**除被修改的那张表外，全文其余字节零差异**。
3. 正文、代码块区块支持双击就地无跳动修改与 `Cmd/Ctrl + Z` 撤销。



### Milestone 5：轻量本地后端与实时文件监听（工作流提效）

* **开发目标**：摆脱浏览器下载沙箱限制，让工具真正融入本地开发与科研环境。
* **核心产出**：`server/` 目录（本地文件读写接口、相对路径图片代理、目录 `chokidar` 监听 + WebSocket 推送）。
* **验收门槛**：终端启动服务并打开本地目录中的 `.md`，外部用编辑器或 Coding Agent 修改该文件保存后，网页端在 1 秒内无感热更新；在网页可视化视图改完按 `Cmd/Ctrl + S` 直接无损写回硬盘原文件。

### Milestone 6：正文轻量类 Word 升级与开源整理

* **开发目标**：将正文区块的编辑态升级为选区悬浮工具栏（加粗/斜体/代码/链接），补齐 `@media print` 高清 PDF 导出样式，并清理插件注册接口与 `README.md`。
* **验收门槛**：编辑正文段落时拥有接近 Word/Notion 的直觉体验，保存后仍满足全局无损约束；打印导出 PDF 时代码块与表格无异常截断。