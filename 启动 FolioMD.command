#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "请先安装 Node.js 22.13 或更新版本。"
  read -r "?按回车退出"
  exit 1
fi
if [[ ! -f node_modules/fastify/package.json || ! -f node_modules/@modelcontextprotocol/sdk/package.json ]]; then
  echo "正在安装运行依赖…"
  npm ci --omit=dev --no-audit --no-fund
fi
exec node scripts/launch.mjs
