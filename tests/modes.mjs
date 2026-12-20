import { chromium } from 'playwright-core'
import { server } from '../server/index.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const app = await server()
const url = await app.listen({ host: '127.0.0.1', port: 0 })
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=1'] })
const p = await browser.newPage({
  permissions: ['clipboard-read', 'clipboard-write'],
  viewport: { width: 1440, height: 940 },
})
p.setDefaultTimeout(4400)
const logs = []
p.on('pageerror', (e) => logs.push(e.message))
const tmp = await mkdtemp(join(tmpdir(), 'folio-modes-')),
  out = process.env.SNAPSHOTS || tmp
const q = (s) => p.locator(s),
  click = (name) => p.getByRole('button', { name, exact: true }).first().click()
const shot = async (name) => {
  if (process.env.SNAPSHOTS) await p.screenshot({ path: join(out, name + '.png'), animations: 'disabled' })
}
async function widths() {
  const values = await p.evaluate(() => {
    const body = document.querySelector('article .paragraph').getBoundingClientRect()
    return Array.from(document.querySelectorAll('article .academic')).map((el) => {
      const r = el.getBoundingClientRect()
      return [Math.abs(r.x - body.x), Math.abs(r.right - body.right)]
    })
  })
  assert.equal(values.length, 2)
  assert.ok(
    values.flat().every((x) => x < 1.1),
    'misaligned table ' + values,
  )
}
try {
  await p.goto(process.env.FOLIO_LOCAL_URL || url)
  await p.waitForFunction(
    () =>
      document.querySelectorAll('figure img').length === 3 &&
      [...document.querySelectorAll('figure img')].every((i) => i.naturalWidth),
  )
  await widths()
  await shot('journal')
  await click('圖文摘頁')
  await p.waitForFunction(() => !document.querySelector('.excerpt .primary').disabled)
  await shot('share')
  const wait = p.waitForEvent('download')
  await click('下載 PNG')
  const dest = join(out, 'share-card.png')
  await (await wait).saveAs(dest)
  const png = await readFile(dest)
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1440])
  await q('.excerpt select').last().selectOption('t2')
  assert.equal(await q('.clipColumns [aria-pressed=true]').count(), 4)
  await q('.clipColumns [aria-pressed=true]').last().click()
  await q('.clipColumns [aria-pressed=false]').last().click()
  await click('複製圖片')
  await p.waitForFunction(async () => (await navigator.clipboard.read())[0].types.includes('image/png'))
  await shot('table-share')
  await click('關閉')
  await q('figure .shareAsset').first().click()
  assert.equal(await q('.excerpt select').last().inputValue(), 'f1')
  await click('關閉')
  await q('.paragraph .prose')
    .first()
    .evaluate((el) => {
      const text = el.querySelector('p').firstChild,
        r = document.createRange()
      r.setStart(text, 0)
      r.setEnd(text, 13)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
    })
  await click('製作摘頁')
  assert.equal(await q('.excerpt select').first().inputValue(), 'quote')
  await click('關閉')
  console.log('PASS · 3:4 PNG, table card, selection')
  if (process.env.SNAPSHOTS) await q('.toast').waitFor({ state: 'hidden' })
  assert.deepEqual(await q('.segmented button').allTextContents(), ['閱讀', '開發'])
  const mode = () => q('.segmented [aria-pressed=true]').textContent()
  const dataRows = q('article .academic').first().locator('tbody tr')
  const rowStyle = (i) =>
    dataRows.nth(i).evaluate((row) => ({
      background: getComputedStyle(row).backgroundColor,
      cells: Array.from(row.cells, (cell) => {
        const css = getComputedStyle(cell)
        return [css.fontWeight, css.color, css.backgroundColor]
      }),
    }))
  const checkRows = async () => {
    await p.mouse.move(4, 158)
    assert.deepEqual(await rowStyle(0), await rowStyle(1))
  }
  const readonly = async () => {
    assert.equal(await mode(), '閱讀')
    assert.equal(
      await q(
        '.source,.divider,.editBlock,.miniEditor,.cell,.captionInput,article [contenteditable=true],.overviewButton,.studyRail,.maskButton',
      ).count(),
      0,
    )
    assert.equal(
      await p.getByRole('button', { name: /編輯代碼|編輯區塊|^編輯$|對照|章節速覽|撤銷|重做/ }).count(),
      0,
    )
    await q('article h1').dblclick()
    await p.keyboard.insertText('禁止寫入')
    await p.evaluate(() => getSelection().removeAllRanges())
    assert.doesNotMatch(await q('article h1').textContent(), /禁止寫入/)
    await q('article .academic tbody td').first().dblclick()
    await p.evaluate(() => getSelection().removeAllRanges())
    assert.equal(await q('[data-editing],.cell,article [contenteditable=true]').count(), 0)
    assert.notEqual((await rowStyle(0)).background, (await rowStyle(1)).background)
    await checkRows()
    await q('.reader').evaluate((el) => (el.scrollTop = 0))
    await p.waitForTimeout(110)
  }
  await readonly()
  assert.ok(await q('.workarea.journal').isVisible())
  const typeAndPosition = async (family) => {
    const used = await q(
      'article :is(h1,h2,h3,.meta span,.meta button,.prose p,.prose strong,figcaption,table th,table td,pre,code):not(.katex *)',
    ).evaluateAll((nodes) => [...new Set(nodes.map((el) => getComputedStyle(el).fontFamily))])
    assert.equal(used.length, 1, used.join(' | '))
    assert.match(used[0], family)
    const meta = await q('article .meta').boundingBox()
    assert.ok(meta.y + meta.height < (await q('article h1').boundingBox()).y)
    return [meta.x, meta.y]
  }
  const normal = await typeAndPosition(/Newsreader Variable/)
  assert.deepEqual(
    await q('.academic table')
      .first()
      .evaluate((t) => [
        getComputedStyle(t).borderTopWidth,
        getComputedStyle(t).borderBottomWidth,
        getComputedStyle(t.querySelector('th')).borderBottomWidth,
        getComputedStyle(t.querySelector('td')).borderBottomWidth,
      ]),
    ['1px', '1px', '1px', '0px'],
  )
  await click('排版設置')
  assert.deepEqual(
    await q('[role=menuitem]')
      .allTextContents()
      .then((rows) => rows.map((r) => r.trim())),
    ['加寬正文'],
  )
  const size = () => q('article').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const original = await size()
  await click('增大字號')
  assert.equal(await size(), original + 1)
  await click('減小字號')
  assert.equal(await size(), original)
  const width = async () => (await q('article').boundingBox()).width
  const narrow = await width()
  const widen = () => p.getByRole('menuitem', { name: '加寬正文' }).click()
  await widen()
  assert.ok((await width()) > narrow)
  await widths()
  await click('排版設置')
  await widen()
  assert.equal(await width(), narrow)
  await click('標記')
  assert.equal(await q('.markToggle').getAttribute('aria-pressed'), 'true')
  const swipe = async (from, to) => {
    const rect = await q('.paragraph .prose p')
      .first()
      .evaluate(
        (el, [a, b]) => {
          const r = new Range()
          r.setStart(el.firstChild, a)
          r.setEnd(el.firstChild, b)
          const { left, right, top, height } = r.getBoundingClientRect()
          return { left, right, y: top + height / 2 }
        },
        [from, to],
      )
    await p.mouse.move(rect.left + 1, rect.y)
    await p.mouse.down()
    await p.mouse.move(rect.right - 1, rect.y, { steps: 7 })
    assert.equal(await q('.quoteAction:visible').count(), 0)
    await p.mouse.up()
  }
  await swipe(0, 4)
  await p.waitForFunction(() => CSS.highlights.has('folio-gold'))
  await click('藍色標記筆')
  await swipe(8, 16)
  await p.waitForFunction(() => CSS.highlights.has('folio-sky'))
  assert.equal(await p.evaluate(() => CSS.highlights.get('folio-gold').size), 1)
  await p.mouse.move(2, 145)
  await shot('pen')
  await p.keyboard.press('Escape')
  assert.equal(await q('.markToggle').getAttribute('aria-pressed'), 'false')
  for (const n of [2, 1]) {
    await click('標記顏色與列表')
    assert.equal(await q('.markJump').count(), n)
    await q('.markDelete').first().click()
  }
  console.log(
    'PASS · continuous two-color highlighting, keyboard exit, typography controls and table rules',
  )

  await p.mouse.move(3, 150)
  const section = q('article .block.h2').nth(2)
  await section.evaluate((el) => (el.closest('.reader').scrollTop = el.offsetTop - 25))
  const position = (await section.boundingBox()).y
  await click('紙墨色譜')
  await click('瓷白青花')
  await click('取消')
  assert.ok(Math.abs((await section.boundingBox()).y - position) < 5)
  await q('.reader').evaluate((el) => (el.scrollTop = 0))
  await p.waitForTimeout(155)
  await q('.paragraph .prose p')
    .first()
    .evaluate((el) => {
      const r = new Range()
      r.setStart(el.firstChild, 0)
      r.setEnd(el.firstChild, el.firstChild.length)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
    })
  await q('.quoteAction').waitFor()
  await shot('palette')
  await click('黃色標記')
  await p.waitForFunction(() => CSS.highlights.has('folio-gold'))
  const highlights = () =>
    p.evaluate(() => Array.from(CSS.highlights.get('folio-gold') || [], (r) => r.toString()))
  const checkMarkStyle = async (ink) => {
    const style = await q('.paragraph .prose p')
      .first()
      .evaluate((el, name) => {
        const css = getComputedStyle(el, '::highlight(folio-' + name + ')')
        return {
          background: css.backgroundColor,
          line: css.textDecorationLine,
        }
      }, ink)
    assert.notEqual(style.background, 'rgba(0, 0, 0, 0)')
    assert.equal(style.line, 'none')
  }
  const savedMark = await highlights()
  await checkMarkStyle('gold')
  assert.match(savedMark[0], /高維數據/)
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /高維數據|流形學習/)
  await click('標記顏色與列表')
  assert.equal(await q('.markJump').textContent(), savedMark[0])
  await shot('mark-list')
  await q('.markJump').click()
  await click('紙墨色譜')
  await click('瓷白青花')
  await click('應用配色')
  await widths()
  await readonly()
  assert.ok(await q('.workarea.journal').isVisible())
  assert.deepEqual(await typeAndPosition(/Songti SC/), normal)
  assert.ok(await q('aside').isVisible())
  assert.deepEqual(await highlights(), savedMark)
  await checkMarkStyle('gold')
  assert.ok(
    await q('.prose strong').evaluateAll(
      (nodes) =>
        nodes.length > 0 &&
        nodes.every((el) => {
          const style = getComputedStyle(el)
          return (
            style.backgroundImage === 'none' &&
            style.backgroundColor === 'rgba(0, 0, 0, 0)' &&
            style.color === getComputedStyle(el.parentElement).color &&
            Number(style.fontWeight) >= 600
          )
        }),
    ),
  )
  await p.mouse.move(4, 158)
  await p.waitForTimeout(220)
  await shot('cobalt')
  await click('切至夜間')
  await checkMarkStyle('gold')
  await shot('cobalt-night')
  await click('切至日間')
  await click('開發')
  assert.equal(await mode(), '開發')
  await q('.source .cm-content').waitFor()
  await checkRows()
  assert.equal(await q('.richToggle,.markToggle').count(), 0)
  assert.deepEqual(await highlights(), [])
  const rect = await q('.divider').boundingBox()
  await p.mouse.move(rect.x, rect.y + 74)
  await p.mouse.down()
  await p.mouse.move(rect.x + 110, rect.y + 74, { steps: 8 })
  await p.mouse.up()
  const moved = await q('.divider').boundingBox()
  assert.ok(moved.x > rect.x + 95)
  await q('.divider').press('ArrowLeft')
  assert.ok((await q('.divider').boundingBox()).x < moved.x)
  await widths()
  const checkDevWidth = async () => {
    const bodyWidth = async () => (await q('article .paragraph').first().boundingBox()).width
    const initial = await bodyWidth()
    const splitter = await q('.divider').boundingBox()
    await click('排版設置')
    await widen()
    assert.ok((await bodyWidth()) > initial, 'development preview should widen')
    assert.deepEqual(await q('.divider').boundingBox(), splitter)
    assert.ok(await q('.reader').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    const edit = await q('.editBlock').first().boundingBox()
    if (edit) {
      assert.ok(edit.x >= (await q('.reader').boundingBox()).x + 4)
      assert.ok(edit.x + edit.width <= (await q('article').boundingBox()).x)
    }
    await widths()
    await click('排版設置')
    await widen()
    assert.equal(await bodyWidth(), initial)
  }
  await checkDevWidth()
  await p.setViewportSize({ width: 2560, height: 940 })
  await checkDevWidth()
  await p.setViewportSize({ width: 1440, height: 940 })
  console.log('PASS · development preview widens and resets without moving the divider')
  await click('開發')
  assert.equal(await q('.source').count(), 1)
  await click('定位代碼')
  await p.keyboard.press('Escape')
  await p.mouse.move(4, 158)
  await shot('dev')
  await click('閱讀')
  assert.ok(await q('.workarea.journal').isVisible())
  assert.deepEqual(await highlights(), savedMark)
  await click('導出')
  await p.getByRole('menuitem', { name: '複製排版' }).click()
  await q('.toast').filter({ hasText: '已複製排版' }).waitFor()
  const html = await p.evaluate(
    async () => await (await (await navigator.clipboard.read())[0].getType('text/html')).text(),
  )
  assert.ok(html.includes('data:image/png') && html.includes('font-size:') && html.includes('流形假設'))
  assert.match(html, /#234F94|rgb\(35, 79, 148\)/i)
  const copiedRowStyles = await p.evaluate((source) => {
    const rows = new DOMParser().parseFromString(source, 'text/html').querySelectorAll('tbody tr')
    return Array.from(rows)
      .slice(0, 2)
      .map((row) => Array.from(row.cells, (cell) => cell.style.cssText))
  }, html)
  assert.equal(copiedRowStyles.length, 2)
  assert.deepEqual(copiedRowStyles[0], copiedRowStyles[1])
  assert.doesNotMatch(html, /linear-gradient|folio-gold|::highlight/)
  assert.doesNotMatch(html, /編輯區塊|揭曉關鍵詞|▰▰▰|遮住關鍵詞|閱讀線索|章節速覽/)
  await click('導出')
  const download = p.waitForEvent('download')
  await p.getByRole('menuitem', { name: '離線 HTML' }).click()
  const output = await readFile(await (await download).path(), 'utf8')
  const rendered = output.slice(output.indexOf('<body>'))
  assert.match(rendered, /<main[^>]+class="[^"]*journal/)
  assert.ok(rendered.includes('流形假設'))
  assert.doesNotMatch(rendered, /揭曉關鍵詞|▰▰▰|role="button"|class="revealed"|class="masked"/)
  assert.ok(await q('.workarea.journal').isVisible())

  const event = p.waitForEvent('download')
  await p.keyboard.press('Control+s')
  const raw = await readFile(await (await event).path())
  assert.deepEqual(raw, await readFile('public/examples/流形學習.md'))
  await q('.block.table').first().scrollIntoViewIfNeeded()
  await shot('table')
  await q('.academic .shareAsset').last().click()
  assert.equal(await q('.excerpt select').last().inputValue(), 't2')
  await p.waitForFunction(() => !document.querySelector('.excerpt .primary').disabled)
  await shot('metrics')
  await click('關閉')
  await q('.reader').evaluate((el) => (el.scrollTop = 0))
  console.log(
    'PASS · 2 modes, read-only body, marks, resizable split, table alignment, rich copy and offline HTML, Markdown byte identity',
  )
  const tab = (name) => q('.tab').filter({ hasText: name })
  // After a reorder the next drag source can still be over its destination.
  const settleTabs = () =>
    q('.tabs').evaluate(async (bar) => {
      await Promise.allSettled(bar.getAnimations({ subtree: true }).map((a) => a.finished))
    })
  await tab('README').dragTo(tab('流形學習'), { targetPosition: { x: 8, y: 16 } })
  assert.ok((await q('.tab').first().innerText()).includes('README'))
  await settleTabs()
  await tab('實驗記錄').dragTo(tab('流形學習'))
  await q('.groupLabel').first().waitFor()
  assert.equal(await q('.grouped').count(), 2)
  await settleTabs()
  await q('.groupLabel').dblclick()
  await q('input[aria-label="標籤組名稱"]').fill('我的研究')
  await p.keyboard.press('Enter')
  await q('.groupLabel').filter({ hasText: '我的研究' }).click()
  assert.equal(await q('.grouped').count(), 0)
  await tab('README').dragTo(q('.groupLabel'))
  assert.equal(await q('.grouped').count(), 3)
  await settleTabs()
  await tab('README').dragTo(q('.new'))
  assert.equal(await q('.grouped').count(), 2)
  await shot('group')
  await q('.groupOptions').click()
  await p.getByRole('menuitem', { name: '取消分組' }).click()
  assert.equal(await q('.grouped').count(), 0)
  const open = async (n) =>
    q('input[type=file]')
      .first()
      .setInputFiles(
        Array.from({ length: n }, (_, i) => ({
          name: 'report-' + i + '.md',
          mimeType: 'text/markdown',
          buffer: Buffer.from('# Report ' + i),
        })),
      )
  await open(2)
  await q('h1').getByText('Report 0').waitFor()
  assert.equal(await q('.groupHead').count(), 0)
  await open(3)
  await q('.groupHead').waitFor()
  assert.equal(await q('.grouped').count(), 3)
  const dir = join(tmp, '現場筆記')
  await mkdir(dir)
  await writeFile(join(dir, 'alone.md'), '# Folder')
  await q('input[webkitdirectory]').setInputFiles(dir)
  await q('.groupLabel').filter({ hasText: '現場筆記' }).waitFor()
  assert.equal(await q('.grouped').count(), 4)
  console.log(
    'PASS · drag reorder, drop to group, rename, collapse, move out, dissolve, batch thresholds and one-file folder',
  )
  await p.goto(process.env.FOLIO_LOCAL_URL || url)
  await p.waitForFunction(() => document.querySelector('figure img')?.naturalWidth)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(120)
  await widths()
  await shot('mobile')
  assert.ok(await q('header').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await p.waitForFunction(() => CSS.highlights.has('folio-gold'))
  assert.deepEqual(await highlights(), savedMark)
  await click('標記顏色與列表')
  await q('.markDelete').click()
  assert.deepEqual(await highlights(), [])
  await p.reload()
  await q('article h1').waitFor()
  await p.waitForTimeout(200)
  assert.deepEqual(await highlights(), [])
  await p.waitForTimeout(180)
  await shot('mobile-cobalt')
  for (const name of ['閱讀', '開發']) {
    await click(name)
    if (name === '閱讀') await click('標記')
    for (const width of [320, 360, 390, 430, 460, 540, 600, 700, 720, 768, 852, 1024]) {
      await p.setViewportSize({ width, height: 844 })
      for (const sel of ['.toolbar', '.reader']) {
        assert.ok(
          await q(sel).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          name + sel + ' overflow at ' + width,
        )
      }
      if (name === '開發') assert.ok(await q('.source').isVisible())
      if (width === 390 && name === '開發') {
        await checkDevWidth()
        await shot('mobile-dev')
      }
      await widths()
    }
  }
  await p.setViewportSize({ width: 1440, height: 940 })
  await q('input[type=file]')
    .first()
    .setInputFiles({
      name: 'note.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# 隨手記\n\n今天的**好天氣**適合出門。\n\n下一段的風景。'),
    })
  await q('article h1').getByText('隨手記').waitFor()
  assert.equal(await mode(), '閱讀')
  await q('article').evaluate((el) => {
    const r = new Range(),
      texts = el.querySelectorAll('.prose p')
    r.setStart(texts[0].firstChild, 1)
    r.setEnd(texts[1].firstChild, 3)
    getSelection().removeAllRanges()
    getSelection().addRange(r)
  })
  await click('藍色標記')
  const blueRanges = () =>
    p.evaluate(() => Array.from(CSS.highlights.get('folio-sky'), (r) => r.toString()))
  const parts = ['天的好天氣適合出門。', '下一段']
  await checkMarkStyle('sky')
  assert.deepEqual(await blueRanges(), parts)
  await click('切至夜間')
  await checkMarkStyle('sky')
  assert.deepEqual(await blueRanges(), parts)
  await click('標記顏色與列表')
  await q('.markDelete').click()
  await click('切至日間')
  assert.equal(await p.evaluate(() => CSS.highlights.has('folio-sky')), false)
  console.log(
    'PASS · manual marks persist across paper changes, including multi-block selection and deletion',
  )
  await click('開發')
  await q('article h1').dblclick()
  await p.keyboard.press('End')
  await p.keyboard.insertText('保留')
  await p.keyboard.press('Control+Enter')
  await q('article h1').getByText(/保留/).waitFor()
  await click('閱讀')
  await p.keyboard.press('Control+z')
  await p.waitForTimeout(150)
  assert.match(await q('article h1').textContent(), /保留/)
  await click('開發')
  await p.keyboard.press('Control+z')
  await q('article h1').getByText('隨手記', { exact: true }).waitFor()
  assert.deepEqual(logs, [])
  console.log(
    'PASS · mobile controls, width, persistent marks, multi-block highlighting and edit isolation',
  )
} catch (e) {
  await shot('failed')
  console.log(logs)
  throw e
} finally {
  await browser.close()
  await app.close()
}
