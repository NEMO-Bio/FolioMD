import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { server } from '../server/index.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const root = await realpath(await mkdtemp(join(tmpdir(), 'folio-review-')))
process.env.FOLIOMD_HOME = join(root, '.folio')
process.env.FOLIOMD_NO_OPEN = '1'
const app = await server()
const url = await app.listen({ host: '127.0.0.1', port: 0 })
const env = { ...process.env, FOLIOMD_PORT: new URL(url).port }
const c = new Client({ name: 'Codex', version: '1' })
const call = async (name, args) => {
  const resp = await c.callTool({ name: 'foliomd_' + name, arguments: args })
  assert.ok(!resp.isError, JSON.stringify(resp.content))
  return resp.structuredContent
}
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const p = await browser.newPage({
  viewport: { width: 1440, height: 930 },
  permissions: ['clipboard-write', 'clipboard-read'],
})
const errors = []
p.on('pageerror', (e) => errors.push(e.stack))
p.setDefaultTimeout(5000)
const q = (s) => p.locator(s)
async function checkDrawerWidth(page) {
  const layout = () =>
    page.locator('aside, .reader, article').evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, width } = node.getBoundingClientRect()
        return [x, width]
      }),
    )
  const initial = await layout()
  for (const button of await page.locator('.assetTabs button').all()) {
    await button.click()
    assert.deepEqual(await layout(), initial, await button.innerText())
  }
}
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
const shot = async (name) => {
  if (!process.env.SNAPSHOTS) return
  await p.mouse.move(0, 0)
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(320)
  await p.screenshot({ path: join(process.env.SNAPSHOTS, name + '.png') })
}
const claim = '在內部評測中，混合檢索將首條命中率提升了 18%，且沒有增加查詢延遲。'
const raw = [
  '\ufeff---',
  'title: 保留元數據',
  '---',
  '',
  '# 知識庫檢索升級方案',
  '',
  claim,
  '',
  '## 一、檢索策略',
  '',
  '保留關鍵詞召回，引入向量檢索，再用輕量模型對候選片段重新排序。建議先在技術文稿庫灰度上線，觀察兩週後評估是否擴大範圍。  ',
  '',
  '|檢索方式|  相關度閾值 |延遲上限|首條命中率|',
  '|:---|---:|---:|---:|',
  '|關鍵詞檢索|  0.65 |80 ms|62%|',
  '|向量檢索|  0.75 |100 ms|73%|',
  '|混合檢索|  0.80 |100 ms|80%|',
  '',
  '## 二、上線條件',
  '',
  '對照組沿用現有索引。若連續兩個觀察窗口超過延遲上限，切回舊版。監測口徑見 [[評測記錄|評測記錄]]。',
  '',
  '![[plot.png|400]]',
  '',
  '~~~sh',
  'echo sample',
  '~~~',
  '',
].join('\r\n')
const path = join(root, 'PLAN.md')
const getReview = (r, waitSeconds = 0) => call('get_review', { reviewId: r.reviewId, waitSeconds })
async function edit() {
  const table = q('.block.table')
  await table.hover()
  await table.locator('.switchEdit').click()
  await q('.block.table.editing').waitFor()
  const cell = q('.cell input').filter({ visible: true })
  const index = await cell.evaluateAll((es) => es.findIndex((e) => e.value === '0.80'))
  assert.ok(index >= 0)
  await cell.nth(index).fill('0.95')
  await p.keyboard.press('Tab')
  await p.keyboard.press('Control+Enter')
  await q('.academic').getByText('0.95', { exact: true }).waitFor()
  await click('閱讀')
}
try {
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['server/cli.mjs', 'mcp', '--root', root],
      env,
    }),
  )
  assert.equal((await c.listTools()).tools.length, 3)
  await writeFile(path, raw)
  await copyFile('public/examples/figures/swiss-roll.png', join(root, 'plot.png'))
  assert.equal((await fetch(url + '/api/intake', { method: 'POST' })).status, 403)
  assert.equal((await fetch(url + '/api/session', { headers: { 'X-Folio': 'local' } })).status, 403)
  const token = await readFile(join(root, '.folio/token'), 'utf8')
  const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' }
  const post = (body, h = headers, route = 'intake') =>
    fetch(url + '/api/' + route, { method: 'POST', headers: h, body: JSON.stringify(body) })
  assert.equal(
    (await post({ content: 'not allowed' }, { ...headers, origin: 'https://example.invalid' })).status,
    403,
  )
  assert.equal((await post({ content: 'invalid', filePath: path })).status, 400)
  assert.equal((await post({ filePath: path })).status, 400)
  assert.equal((await post({ status: 'approved' }, headers, 'decision')).status, 403)
  const denied = await c.callTool({
    name: 'foliomd_open_file',
    arguments: { path: await realpath('README.md') },
  })
  assert.equal(denied.isError, true)
  const first = await call('open_file', { path })
  assert.equal(first.status, 'queued')
  await p.goto(url)
  await q('article h1').filter({ hasText: '知識庫檢索升級方案' }).waitFor()
  assert.match(await q('.meta .byline').innerText(), /Codex 侍郎/)
  await p.waitForFunction(() => document.querySelector('article img')?.naturalWidth)
  assert.equal(await q('a[href^="#folio-wiki="]').count(), 1)
  assert.equal((await call('open_file', { path })).reviewId, first.reviewId)
  assert.equal(await q('.tab').filter({ hasText: 'PLAN.md' }).count(), 1)
  await q('.paragraph .prose p')
    .first()
    .evaluate((el) => {
      const r = new Range()
      r.selectNodeContents(el)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
    })
  await q('.quoteNote').click()
  await click('何出此言？')
  await shot('review-draft')
  await click('落批')
  assert.match(await q('.noteItem').innerText(), /L7/)
  await q('.academic tbody td').filter({ hasText: '0.80' }).click({ button: 'right' })
  await click('詳呈隱情')
  await click('落批')
  await checkDrawerWidth(p)
  await shot('review')
  await click('切至夜間')
  await shot('review-dark')
  await click('切至日間')
  assert.equal(await q('.locale').count(),0)
  const pending = await getReview(first)
  assert.equal(pending.status, 'opened')
  assert.equal(pending.comments, undefined)
  await edit()
  await q('.sendBack').click()
  await q('.decision .reportSummary').waitFor()
  await shot('decision')
  await q('.decision').getByText('複製審閱意見', { exact: true }).click()
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /L7/)
  const waiting = getReview(first, 5)
  await q('.decision .stampAction').click()
  await q('.verdict').waitFor()
  const report = await waiting
  assert.equal(report.status, 'returned')
  assert.equal(report.written, false)
  assert.equal(report.comments.length, 2)
  assert.equal(report.comments[0].quote, claim)
  assert.equal(report.comments[0].line, 7)
  assert.equal(report.comments[1].line, 17)
  assert.match(report.comments[1].quote, /混合檢索 · 相關度閾值 · 0.80/)
  assert.equal(report.changes.length, 1)
  assert.equal(report.changes[0].line, 17)
  assert.equal(report.cells[0].after, '0.95')
  assert.equal(await readFile(path, 'utf8'), raw)
  console.log(
    'PASS · SDK stdio intake, root restriction, browser delivery, dual feedback, exact lines, private drafts and unchanged disk',
  )
  const revised = raw.replace('提升了 18%', '提升了 18 個百分點')
  await writeFile(path, revised)
  const rerun = await call('open_file', { path })
  assert.notEqual(rerun.reviewId, first.reviewId)
  await q('article p').filter({ hasText: '18 個百分點' }).first().waitFor()
  assert.equal(await q('.tab').filter({ hasText: 'PLAN.md' }).count(), 1)
  await q('.noteTab').click()
  await q('.previousReview summary').click()
  assert.match(await q('.previousReview pre').innerText(), /0.95/)
  assert.equal(await q('.noteItem').count(), 0)
  assert.equal((await getReview(rerun)).status, 'opened')
  assert.equal((await getReview(first)).status, 'returned')
  await q('article .codeBody pre.shiki').first().scrollIntoViewIfNeeded()
  await p.waitForTimeout(200)
  await q('article .codeBody pre')
    .first()
    .evaluate((el) => {
      const r = new Range()
      r.selectNodeContents(el)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
    })
  await q('.quoteNote').click()
  await click('此處甚好')
  await click('落批')
  assert.match(await q('.noteItem').innerText(), /echo sample/)
  const editOnDisk = revised + '\\n外部修改'
  await writeFile(path, editOnDisk)
  const collision = await call('open_file', { path })
  await q('.conflict').waitFor()
  assert.equal((await getReview(collision)).status, 'conflict')
  assert.equal(await q('.noteItem').count(), 1)
  assert.equal(await readFile(path, 'utf8'), editOnDisk)
  console.log('PASS · re-review preserves the prior decision, code selection and conflicting drafts')
  const other = join(root, '修訂版.md')
  await writeFile(other, raw)
  const second = await call('open_file', { path: other })
  await q('.tab').filter({ hasText: '修訂版.md' }).waitFor()
  await edit()
  await q('.approve').click()
  await q('.decision .stampAction').click()
  await q('.verdict').waitFor()
  const verdict = await getReview(second)
  assert.equal(verdict.status, 'approved')
  assert.equal(verdict.written, true)
  assert.equal(await readFile(other, 'utf8'), raw.replace('0.80', '0.95'))
  await shot('approved')
  const long = await call('render_markdown', {
    content: '# 架構複核\n\n' + '請仔細核驗這項指標。'.repeat(450),
  })
  await q('h1').filter({ hasText: '架構複核' }).waitFor()
  await q('.approve').click()
  await q('.decision .caution').waitFor()
  await shot('hasty')
  await click('再讀一遍')
  assert.equal((await getReview(long)).status, 'opened')
  const cli = spawn(process.execPath, ['server/cli.mjs', '-', '--sender', 'Claude'], { env })
  let stdout = ''
  cli.stdout.on('data', (chunk) => (stdout += chunk))
  cli.stdin.end('# 終端報告\n\n完成')
  const [exitCode] = await once(cli, 'close')
  assert.equal(exitCode, 0)
  await q('h1').filter({ hasText: '終端報告' }).waitFor()
  assert.match(await q('.meta .byline').innerText(), /Claude 閣老/)
  assert.equal((await getReview(JSON.parse(stdout))).status, 'opened')
  const side = await post({
    source: 'script',
    sender: '本地腳本',
    group: '評測週報',
    content: '# 附錄一',
    focus: false,
  })
  assert.equal(side.status, 200)
  await q('.tab').filter({ hasText: '附錄一' }).waitFor()
  await q('article h1').filter({ hasText: '終端報告' }).waitFor()
  assert.equal(
    await q('.groupLabel')
      .first()
      .innerText()
      .then((t) => t.includes('評測週報')),
    true,
  )
  assert.equal((await getReview(await side.json())).status, 'opened')
  const formatted = join(root, 'prose.md')
  const before = '# 初稿\r\n\r\n__閾值__ 取 0.80，詳見[報告](https://example.com "保留鏈接標題")。  \r\n'
  await writeFile(formatted, before)
  const proseTask = await call('open_file', { path: formatted })
  await q('article h1').filter({ hasText: '初稿' }).waitFor()
  await q('.block.paragraph').hover()
  await q('.block.paragraph .switchEdit').click()
  await q('.paragraph .prose[contenteditable=true] p').evaluate((el) => {
    const text = Array.from(el.childNodes).find((n) => n.textContent.includes('0.80'))
    text.textContent = text.textContent.replace('0.80', '0.75')
  })
  await p.keyboard.press('Control+Enter')
  await q('.paragraph .prose[contenteditable=false]').filter({ hasText: '0.75' }).waitFor()
  await q('.approve').click()
  await q('.decision .stampAction').click()
  await q('.verdict').waitFor()
  assert.equal((await getReview(proseTask)).status, 'approved')
  assert.equal(await readFile(formatted, 'utf8'), before.replace('0.80', '0.75'))
  console.log('PASS · text-only edits retain neighboring emphasis syntax, link titles and spaces')
  const demo = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  demo.setDefaultTimeout(4500)
  await demo.goto(url + '/?example=review')
  await demo.locator('article h1').filter({ hasText: '知識庫檢索升級方案' }).waitFor()
  await demo.getByRole('button', { name: '展開側欄' }).click()
  await checkDrawerWidth(demo)
  await demo.locator('.newNote').click()
  await demo.locator('.signs button').first().click()
  await demo.locator('.stampAction').click()
  assert.equal(await demo.locator('.noteItem').count(), 1)
  assert.ok(await demo.evaluate(() => document.body.scrollWidth <= innerWidth))
  if (process.env.SNAPSHOTS)
    await demo.screenshot({ path: join(process.env.SNAPSHOTS, 'review-mobile.png') })
  await demo.close()
  assert.deepEqual(errors, [])
  console.log(
    'PASS · explicit approval changes one cell only including CRLF and BOM, quick review warning and CLI pipe',
  )
} catch (e) {
  await shot('review-fail')
  console.log(
    errors,
    await p
      .locator('body')
      .innerText()
      .then((t) => t.slice(0, 850)),
  )
  throw e
} finally {
  await c.close()
  await browser.close()
  await app.close()
  await rm(root, { recursive: true, force: true })
}
