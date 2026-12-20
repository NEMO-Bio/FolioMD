import { server } from '../server/index.mjs'
import { chromium } from 'playwright-core'
import { mkdtemp, readFile, writeFile, copyFile, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const root = await mkdtemp(join(tmpdir(), 'folio-test-'))
const local = await server(root, { token: 'test-key' })
const base = await local.listen({ port: 0, host: '127.0.0.1' })
// Exercise actual subpixel table rules. Page emulation alone only scales screenshots.
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--force-device-scale-factor=2'],
})
const context = await browser.newContext({
  deviceScaleFactor: 2,
  permissions: ['clipboard-read', 'clipboard-write'],
  viewport: { width: 1380, height: 900 },
})
const page = await context.newPage()
const log = []
page.on('pageerror', (e) => log.push(e.stack))
page.setDefaultTimeout(5000)
const q = (s) => page.locator(s),
  btn = (name) => page.getByRole('button', { name, exact: true }).first(),
  click = async (n) => btn(n).click()
const capture = async (name) => {
  if (process.env.SNAPSHOTS) await page.screenshot({ path: join(process.env.SNAPSHOTS, name + '.png') })
}
const prefix =
  '\ufeff---\r\ntitle: Keep\r\n---\r\n\r\n<!-- untouched -->\n\n# 測試🌲\r\n\r\n![本地插圖](figures/neighbors.png)\r\n\r\n'
const table = '| 測試 | 分數 |\r\n|---|---:|\r\n| 甲 | 2 |\r\n| 乙 | 1 |'
const end = '\r\n\r\n中文English保留雙空格  \r\nAnd the end.\n'
const initial = prefix + table + end
try {
  await page.goto(base)
  await q('h1').first().waitFor()
  await q('pre.shiki').waitFor({ state: 'attached' })
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.imageFrame img')).filter((img) => img.naturalWidth > 0)
        .length === 3,
  )
  assert.equal(await q('.folded').count(), 1)
  assert.match(await page.title(), /冊頁/)
  assert.deepEqual(await q('.assetTabs button').allTextContents(), ['綱要', '圖錄', '表譜', '朱批'])
  const palette = () =>
    page.evaluate(() => {
      const style = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo)
      return [
        style('.reader').backgroundColor,
        style('aside').backgroundColor,
        style('article').color,
        style('figcaption').color,
        style('.tab[aria-selected=true]', '::before').backgroundColor,
        style('.brand .seal').backgroundColor,
        style('aside').borderLeftColor,
      ]
    })
  assert.deepEqual(await palette(), [
    'rgb(252, 250, 245)',
    'rgb(248, 245, 238)',
    'rgb(31, 30, 28)',
    'rgb(110, 106, 97)',
    'rgb(46, 89, 85)',
    'rgb(182, 59, 46)',
    'rgb(230, 223, 211)',
  ])
  assert.deepEqual(
    await q('.academic table')
      .first()
      .evaluate((table) => [
        getComputedStyle(table).borderTopWidth,
        getComputedStyle(table).borderBottomWidth,
        getComputedStyle(table.querySelector('th')).borderBottomWidth,
        getComputedStyle(table.querySelector('td')).borderRightWidth,
        getComputedStyle(table.querySelector('td:nth-child(3)')).textAlign,
        getComputedStyle(table).fontVariantNumeric.includes('tabular-nums'),
      ]),
    ['1.5px', '1.5px', '0.5px', '0px', 'right', true],
  )
  const verifyEditing = async () => {
    const line = await q('.block.editing').evaluate((el) => {
      const style = getComputedStyle(el, '::before')
      return [style.width, style.backgroundColor, getComputedStyle(el).outlineStyle]
    })
    assert.deepEqual(line, ['2px', 'rgb(182, 59, 46)', 'none'])
  }
  await click('圖錄')
  assert.equal(await q('.thumb').count(), 3)
  await q('.thumb').first().click()
  await click('放大')
  await click('關閉')
  await click('表譜')
  await q('.thumb').last().click()
  await q('.modal .subButton').first().click()
  await page.getByRole('menuitem', { name: 'TSV · Excel' }).click()
  assert.equal(
    (await page.evaluate(() => navigator.clipboard.readText())).split('\n')[0].split('\t').length,
    10,
  )
  await click('關閉')
  await click('綱要')
  await click('切至夜間')
  await q('html[data-theme=dark]').waitFor()
  assert.deepEqual(await palette(), [
    'rgb(24, 24, 23)',
    'rgb(29, 29, 27)',
    'rgb(232, 228, 218)',
    'rgb(171, 166, 157)',
    'rgb(104, 163, 155)',
    'rgb(214, 90, 75)',
    'rgb(55, 54, 51)',
  ])
  await click('開發')
  await q('article .paragraph').first().click()
  assert.ok(await q('.cm-line.linked-line').count())
  assert.ok(
    await q('.reader').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    'wide tables must stay within preview',
  )
  await capture('split')
  await click('切至日間')
  const title = q('article h1')
  const before = await title.boundingBox()
  await title.dblclick()
  await verifyEditing()
  await title.evaluate((el) => window.getSelection().collapse(el, el.childNodes.length))
  await page.keyboard.insertText('測試')
  await page.keyboard.press('Control+Enter')
  await page.getByRole('heading', { name: /降維測試/ }).waitFor()
  assert.equal((await title.boundingBox()).y, before.y)
  assert.equal(
    await q('.tab[data-dirty] i')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(182, 59, 46)',
  )
  await page.keyboard.press('Control+z')
  await page.getByRole('heading', { name: '流形學習與非線性降維', exact: true }).waitFor()
  await page.getByText('實驗記錄.md', { exact: true }).first().click()
  await click('開發')
  await q('.academic tbody td').first().dblclick()
  await verifyEditing()
  await click('新增行')
  await click('新增列')
  await click('提交表格')
  await q('.academic tbody tr').nth(3).waitFor()
  assert.equal(await q('.academic th').count(), 4)
  console.log(
    'PASS · figures, Mermaid, Shiki, TSV, split linkage, heading edit/undo, row and column insertion',
  )
  const demo = join(root, 'note.md')
  await mkdir(join(root, 'figures'))
  await copyFile('public/examples/figures/neighbors.png', join(root, 'figures/neighbors.png'))
  await writeFile(demo, initial)
  await symlink(demo, join(root, 'link.md'))
  await q('input[webkitdirectory]').setInputFiles(root)
  await page.getByRole('heading', { name: '測試🌲' }).waitFor()
  await page.waitForFunction(() => document.querySelector('.imageFrame img')?.naturalWidth)
  await q('.academic th button').last().click()
  assert.equal(await q('.academic tbody td').first().innerText(), '乙')
  await click('開發')
  await q('.academic tbody td').nth(1).dblclick()
  await q('.cell input:focus').fill('4.25')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Control+Enter')
  await q('.academic').getByText('4.25', { exact: true }).waitFor()
  const event = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const saved = await readFile(await (await event).path(), 'utf8')
  assert.ok(
    saved.startsWith(prefix) &&
      saved.endsWith(end) &&
      saved.includes('4.25') &&
      saved.indexOf('甲') < saved.indexOf('乙'),
  )
  console.log('PASS · folder import and sorted cell edit, identical surrounding bytes on download')
  const headers = { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' }
  assert.equal((await fetch(base + '/api/file?path=link.md', { headers })).status, 400)
  assert.equal(
    (
      await fetch(base + '/api/file?path=note.md', {
        headers: { ...headers, Origin: 'https://example.org' },
      })
    ).status,
    403,
  )
  assert.equal((await fetch(base + '/api/file?path=note.md')).status, 403)
  assert.equal(
    (
      await fetch(base + '/api/file', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ path: 'note.md', base: 'stale', raw: 'bad' }),
      })
    ).status,
    409,
  )
  assert.equal(await readFile(demo, 'utf8'), initial)
  await page.goto(base)
  await page.getByText('工作區已連接', { exact: true }).waitFor()
  await page.getByRole('heading', { name: '測試🌲' }).waitFor()
  await page.waitForFunction(() => document.querySelector('.imageFrame img')?.naturalWidth)
  const time = Date.now()
  await writeFile(demo, initial.replace('測試🌲', '熱更新'))
  await page.getByRole('heading', { name: '熱更新', exact: true }).waitFor()
  const ms = Date.now() - time
  console.log('PASS · WebSocket update in ' + ms + 'ms')
  await click('開發')
  await q('.academic tbody td').nth(1).dblclick()
  await q('.cell input:focus').fill('9.5')
  await page.keyboard.press('Control+s')
  await page.getByText('已保存至本地文件').waitFor()
  const final = await readFile(demo, 'utf8')
  assert.ok(
    final.startsWith(prefix.replace('測試🌲', '熱更新')) && final.endsWith(end) && final.includes('9.5'),
  )
  await click('開發')
  await q('.source .cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText(' abc')
  await writeFile(demo, '# 別處更新')
  await q('.conflict').waitFor()
  assert.equal(await readFile(demo, 'utf8'), '# 別處更新')
  console.log('PASS · workspace isolation, write-back, conflict detection')
  assert.deepEqual(log, [])
} catch (e) {
  console.log('BROWSER ERRORS', log)
  console.log((await q('body').innerText()).slice(0, 300))
  await capture('failure')
  throw e
} finally {
  await browser.close()
  await local.close()
}
