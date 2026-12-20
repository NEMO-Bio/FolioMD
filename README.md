<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.svg">
    <img src="./assets/logo-light.svg" alt="FolioMD seal" width="84">
  </picture>
</p>

# FolioMD · 冊頁

**Markdown, finally worth reading.**

FolioMD is a local-first workbench for reviewing plans, experiment reports, and other Markdown written by AI agents. Read the report, check the table behind a claim, leave a vermilion margin note, and return a decision with the relevant source lines.

[Try the online demo](https://nemo-bio.github.io/FolioMD/?example=review) · [繁體中文](./README_ZH.md) · [Get a release](https://github.com/NEMO-Bio/FolioMD/releases) · [MIT License](./LICENSE)

![FolioMD · Reviewing an agent report](./assets/social-preview.jpg)

## Review an agent's draft

- **Read and check.** Song-inspired typography, eight paper palettes, and dedicated views for headings, figures, tables, and notes.
- **Annotate in context.** Select text or right-click a table cell to ask for evidence, clarify assumptions, or request alternatives. Review feedback carries the original excerpt and line numbers.
- **Edit locally.** Use the split source view or edit a block in place. Visual edits patch source ranges. A table cell edit retains the surrounding Markdown bytes.
- **Return a decision.** Copy feedback for any agent, or let an MCP client retrieve your confirmed decision, comments, and diff for the submitted revision.
- **Share an excerpt.** Export a chart, table or image, copy formatted text, or create an offline HTML document.

![Review demo](./assets/demo-preview.gif)

## Run locally

The [hosted demo](https://nemo-bio.github.io/FolioMD/) runs as a static browser app. You can open local Markdown and image folders, edit in the browser, and download copies. Direct writes, file watching, and MCP require the local server.

With Node.js 22.13 or later:

```sh
git clone https://github.com/NEMO-Bio/FolioMD.git
cd FolioMD
npm ci
npm run build
npm start
```

Open [the local workbench](http://127.0.0.1:4320). To open a report from the same checkout, use `npm run foliomd -- ./PLAN.md`. To generate MCP configuration for a project directory, use `npm run foliomd -- config --root /absolute/path/to/project`. The [review protocol](./docs/REVIEW.md) documents the CLI, MCP tools, and review decisions.

## Project files

[User guide](./docs/GUIDE.md) · [Architecture notes](./SPEC.md) · [Palette samples](./presets/) · [Contributing](./CONTRIBUTING.md) · [MIT License](./LICENSE)
