import { server } from '../server/index.mjs'
import { chromium } from 'playwright-core'
import { readFile, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const root = process.env.SNAPSHOTS || (await mkdtemp(join(tmpdir(), 'folio-exports-')))
const app = await server()
const url = await app.listen({ host: '127.0.0.1', port: 0 })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const q = (s) => page.locator(s)
try {
  await page.goto(url)
  await q('pre.shiki').waitFor({ state: 'attached' })
  await page.waitForFunction(
    () => [...document.querySelectorAll('figure img')].filter((i) => i.naturalWidth > 0).length === 3,
  )
  await page.pdf({ path: join(root, 'print.pdf'), format: 'A4', printBackground: true })
  await page.getByRole('button', { name: '導出' }).first().click()
  const event = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: '離線 HTML' }).click()
  const dest = join(root, 'offline.html')
  await (await event).saveAs(dest)
  const doc = await readFile(dest, 'utf8')
  assert.ok(!doc.includes('blob:http') && !doc.includes('<script') && doc.includes('data:image/png'))
  const offline = await browser.newPage()
  await offline.context().setOffline(true)
  await offline.goto(pathToFileURL(dest).href)
  assert.equal(
    await offline
      .locator('figure img')
      .evaluateAll((images) => images.filter((i) => i.naturalWidth > 0).length),
    3,
  )
  assert.ok((await offline.locator('.katex').count()) > 2)
  console.log('PASS · offline HTML with embedded images, formulas, code and fonts', doc.length)
  await offline.close()
  await q('.block.paragraph').first().hover()
  await q('.block.paragraph .marginPair button').first().click()
  await q('.reviewDraft textarea').fill('private-review-932')
  await q('.reviewDraft .stampAction').click()
  await page.getByRole('button', { name: '導出', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: '交互 HTML' }).click()
  const target = join(root, 'interactive.html')
  await (await download).saveAs(target)
  const html = await readFile(target, 'utf8')
  assert.doesNotMatch(html, /private-review-932|data-annotated=|class="notePin"|blob:http/)
  const reader = await browser.newPage()
  reader.setDefaultTimeout(4000)
  reader.on('pageerror', (e) => errors.push(e.message))
  await reader.context().setOffline(true)
  await reader.goto(pathToFileURL(target).href)
  await reader.locator('.folioBar button').click()
  assert.equal(await reader.locator('html').getAttribute('data-theme'), 'dark')
  await reader.locator('.folioBar summary').click()
  await reader.locator('.folioBar details a').nth(1).click()
  await reader.waitForURL(/#heading-/)
  await reader.locator('.academic thead th button').first().click()
  assert.equal(await reader.locator('th[aria-sort]').first().getAttribute('aria-sort'), 'ascending')
  await reader.locator('article img').first().click()
  await reader.locator('.folioZoom[open]').waitFor()
  await reader.close()
  await q('.assetTabs button').first().click()
  console.log('PASS · offline interactive HTML, outline, image detail, sorting, theme and review redaction')
  await page.getByRole('button', { name: '開發', exact: true }).click()
  const first = q('.paragraph .prose').first()
  await first.dblclick()
  await first.evaluate((el) => {
    const text = el.querySelector('p').firstChild
    const r = new Range()
    r.setStart(text, 0)
    r.setEnd(text, 4)
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(r)
  })
  await q('.bubble button').first().click()
  await page.keyboard.press('Control+Enter')
  await q('.paragraph strong').first().getByText('高維數據').waitFor()
  await q('.codebox').scrollIntoViewIfNeeded()
  await q('.boxTools button[aria-label="編輯代碼"]').click()
  await q('.miniEditor .cm-content').click()
  await page.keyboard.insertText('sample')
  await page.keyboard.press('Control+Enter')
  await page.waitForFunction(() => document.querySelector('.codeBody')?.textContent.includes('sample'))
  await page.getByRole('button', { name: '新建文稿' }).click()
  await q('.source .cm-content').waitFor()
  await page.keyboard.insertText('# New file\n\nHello World\n')
  await page.getByRole('heading', { name: 'New file' }).waitFor()
  await page.keyboard.press('Control+z')
  await page.waitForFunction(() => !document.querySelector('h1'))
  await page.keyboard.press('Control+Shift+z')
  await page.getByRole('heading', { name: 'New file' }).waitFor()
  console.log('PASS · rich-text selection, code edit, new document, source undo/redo')
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors)
  await page.screenshot({ path: join(root, 'export-failure.png') })
  throw e
} finally {
  await browser.close()
  await app.close()
}
