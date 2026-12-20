#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { resolve, basename } from 'node:path'
import { stat, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { connect } from './client.mjs'
import { openBrowser } from './launch.mjs'
import { server } from './index.mjs'
import { port } from './bridge.mjs'
async function main() {
  const { values, positionals: args } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: 'string' },
      sender: { type: 'string' },
      title: { type: 'string' },
      group: { type: 'string' },
      background: { type: 'boolean' },
      wait: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help)
    return console.log(
      'foliomd [review] file.md ... | cat file.md | foliomd --title 標題 | foliomd serve [目錄] | foliomd mcp --root 目錄 | foliomd config --root 目錄 | foliomd result ID [--wait 45]',
    )
  if (args[0] === 'config') {
    const root = await realpath(values.root || process.cwd())
    if (!(await stat(root)).isDirectory()) throw Error('請指定授權目錄')
    const args = [fileURLToPath(import.meta.url), 'mcp', '--root', root]
    if (values.sender) args.push('--sender', values.sender)
    return console.log(
      JSON.stringify(
        {
          mcpServers: { foliomd: { command: process.execPath, args, env: { FOLIOMD_PORT: String(port) } } },
        },
        null,
        2,
      ),
    )
  }
  if (args[0] === 'mcp')
    return (await import('./mcp.mjs')).serveMcp(resolve(values.root || process.cwd()), values.sender)
  if (args[0] === 'result') {
    const seconds = Number(values.wait || 0)
    if (!args[1] || !Number.isInteger(seconds) || seconds < 0 || seconds > 3600)
      throw Error('需要審閱 ID，等待時間範圍為 0–3600 秒')
    return console.log(JSON.stringify(await (await connect(false)).review(args[1], seconds)))
  }
  if (args[0] === 'review') args.shift()
  if (
    args[0] === 'serve' ||
    (args.length === 1 && (await stat(args[0]).catch(() => null))?.isDirectory())
  ) {
    const app = await server(args[0] === 'serve' ? args[1] : args[0], { openBrowser })
    const url = await app.listen({ host: '127.0.0.1', port })
    console.log('冊頁  ' + url)
    if (!values.background) openBrowser(url)
    return
  }
  const client = await connect()
  if (!args.length && process.stdin.isTTY) return openBrowser(client.url)
  let group = values.group
  if (!group && args.length >= 3) group = basename(process.cwd()) || '案頭文稿'
  const meta = { source: 'cli', sender: values.sender, title: values.title, group }
  if (!args.length || args[0] === '-') {
    const bytes = []
    let size = 0
    for await (const chunk of process.stdin) {
      if ((size += chunk.length) > 8388608) throw Error('文稿超過 8 MiB')
      bytes.push(chunk)
    }
    const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(bytes))
    console.log(JSON.stringify(await client.present({ ...meta, content, focus: !values.background })))
  } else
    for (const [i, path] of args.entries())
      console.log(
        JSON.stringify(
          await client.present({ ...meta, filePath: path, focus: !values.background && i === 0 }),
        ),
      )
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
