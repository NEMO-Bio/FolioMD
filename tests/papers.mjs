import { server } from '../server/index.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const home = await mkdtemp(join(tmpdir(), 'folio-papers-'))
process.env.FOLIOMD_HOME = home
const app = await server()
const base = await app.listen({ host: '127.0.0.1', port: 0 })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({
  viewport: { width: 1440, height: 920 },
  permissions: ['clipboard-read', 'clipboard-write'],
})
p.setDefaultTimeout(10000)
const errors = []
p.on('pageerror', (e) => errors.push(e.stack))
const q = (s) => p.locator(s)
const click = (n) => p.getByRole('button', { name: n, exact: true }).first().click()
const shot = async (n) => {
  if (process.env.SNAPSHOTS) {
    await p.mouse.move(0, 0)
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(220)
    await p.screenshot({ path: join(process.env.SNAPSHOTS, n + '.png') })
  }
}
const paper = async (id, rgb, page = p) => {
  await page.waitForFunction(
    ({ id, rgb }) => {
      const root = document.documentElement,
        reader = document.querySelector('.reader') || root
      return (
        root.getAttribute('data-paper-' + root.dataset.theme) === id &&
        reader &&
        getComputedStyle(reader).backgroundColor === 'rgb(' + rgb + ')'
      )
    },
    { id, rgb },
    { timeout: 3600 },
  )
}
const light = () => paper('xuan', '252, 250, 245')
const cyan = (page = p) => paper('celadon', '250, 251, 248', page)
const night = (page = p) => paper('azurite', '24, 29, 32', page)
try {
  await p.goto(base + '/?example=review')
  await q('article h1').waitFor()
  await light()
  assert.equal(await q('.brand').innerText(), '冊頁')
  assert.equal(await q('.toolbar .lucide-moon').count(), 1)
  assert.equal(await q('.approve').innerText(), '準')
  assert.equal(await q('.sendBack').innerText(), '發回重擬')
  assert.equal(await p.getByRole('button', { name: /富文本/ }).count(), 0)
  await q('.paragraph .prose p')
    .first()
    .evaluate((el) => {
      const r = document.createRange()
      r.selectNodeContents(el)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
    })
  await q('.quoteNote').click()
  assert.deepEqual(await q('.signs button').allInnerTexts(), [
    '著明白回奏',
    '詳呈隱情',
    '另擬他法',
    '何出此言？',
    '此處甚好',
  ])
  await click('何出此言？')
  await q('.reviewDraft textarea').fill('從 62% 到 80%，相差 18 個百分點。請註明基線，並區分相對增幅。')
  await click('落批')
  await q('.academic tbody td').filter({ hasText: '0.80' }).click({ button: 'right' })
  await click('詳呈隱情')
  await q('.reviewDraft textarea').fill('閾值如何選定？請補一組不同閾值下的對照數據。')
  await click('落批')
  for (const [action, seal, capt] of [
    ['.sendBack', '駁', '發回重擬'],
    ['.approve', '準', '準奏'],
  ]) {
    await q(action).click()
    assert.equal(await q('.decisionTitle>span').innerText(), seal)
    assert.equal(await q('.decision .stampAction').innerText(), capt)
    await p.keyboard.press('Escape')
    await q('.decision').waitFor({ state: 'detached' })
  }
  await click('紙墨色譜')
  await q('.paperAlbum').waitFor()
  assert.equal(await q('.paperLeaf').count(), 8)
  assert.equal(await q('.paperTone').count(), 40)
  assert.equal(
    new Set(await q('.paperLeaf svg.paperMotif').evaluateAll((nodes) => nodes.map((el) => el.innerHTML)))
      .size,
    8,
  )
  assert.deepEqual(await q('.paperLegend b').allInnerTexts(), [...'壹貳參肆伍陸柒捌'])
  await p.evaluate(() => {
    const img = new Image()
    img.src = '/album-landscape.webp'
    return img.decode()
  })
  for (const [width, height, key] of [
    [1440, 920, 'album'],
    [1280, 720, 'album-small'],
    [1024, 768, 'album-tablet'],
    [390, 844, 'album-mobile'],
    [320, 640, 'album-narrow'],
  ]) {
    await p.setViewportSize({ width, height })
    await shot(key)
    const dims = await q('.paperAlbum').evaluate((el) => [
      el.scrollWidth - el.clientWidth,
      el.scrollHeight - el.clientHeight,
    ])
    if (process.env.SNAPSHOTS) console.log(key, 'overflow', ...dims)
    assert.ok(dims[0] <= 1)
    if (width >= 1024) assert.equal(dims[1], 0)
  }
  await click('汝窯天青')
  await cyan()
  await shot('trial-narrow')
  await click('汝窯天青色值')
  await shot('tones-narrow')
  assert.ok(await q('.paperTrial').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await p.keyboard.press('Escape')
  await click('取消')
  await p.setViewportSize({ width: 1440, height: 920 })
  await q('.tab').first().waitFor()
  if (!(await q('.noteItem').count())) await q('.notePin').first().click()
  await click('紙墨色譜')
  await click('汝窯天青')
  await shot('trial')
  await click('汝窯天青色值')
  await shot('tones')
  await q('.swatchList button').first().click()
  await p.waitForFunction(async () => (await navigator.clipboard.readText()) === '#FAFBF8')
  await click('複製 CSS')
  await p.waitForFunction(async () => (await navigator.clipboard.readText()).includes('--primary: #226561'))
  await click('汝窯天青色值')
  await p.mouse.move(500, 400)
  await p.mouse.wheel(0, 200)
  await p.waitForFunction(() => document.querySelector('.reader').scrollTop > 150)
  await p.keyboard.press('PageUp')
  await p.waitForFunction(() => document.querySelector('.reader').scrollTop === 0)
  await click('對照原色')
  await light()
  await click('返回試色')
  await cyan()
  await p.keyboard.press('ArrowRight')
  await paper('cobalt', '251, 251, 252')
  await p.keyboard.press('ArrowLeft')
  await cyan()
  await p.keyboard.press('Escape')
  await light()
  assert.equal(await p.evaluate(() => localStorage.getItem('folio:paper:light')), null)
  await click('紙墨色譜')
  await click('淺絳秋山')
  await paper('ochre', '253, 251, 245')
  await click('色譜')
  await light()
  await click('藕荷素絹')
  await paper('lotus', '253, 251, 250')
  await click('上一套配色')
  await click('上一套配色')
  await cyan()
  await click('應用配色')
  await click('紙墨色譜')
  await click('烏漆描金')
  await paper('lacquer', '28, 26, 25')
  assert.equal(await q('.toolbar .lucide-sun').count(), 1)
  await click('對照原色')
  assert.equal(await q('.toolbar .lucide-moon').count(), 1)
  await click('返回試色')
  await shot('trial-gold')
  await click('上一套配色')
  await night()
  await click('應用配色')
  assert.equal(await q('.toolbar .lucide-sun').count(), 1)
  await shot('night')
  await click('圖文摘頁')
  await q('.excerpt canvas').waitFor()
  assert.deepEqual(
    await q('.excerpt canvas').evaluate((c) => [...c.getContext('2d').getImageData(0, 0, 1, 1).data]),
    [24, 29, 32, 255],
  )
  await shot('excerpt-night')
  await click('關閉')
  await q('.academic .graphButton').first().click()
  await q('svg.chartGraphic').waitFor()
  assert.match(await q('svg.chartGraphic').innerHTML(), /#80D5BE/i)
  await shot('chart-night')
  await click('關閉')
  assert.equal(await q('.noteItem').count(), 2)
  await click('紙墨色譜')
  await shot('album-dark')
  await click('漆器徽墨')
  await paper('ink', '24, 24, 23')
  await click('取消')
  await night()
  await p.reload()
  await q('article h1').waitFor()
  await cyan()
  await click('切至夜間')
  await night()
  await click('切至日間')
  await cyan()
  await click('開發')
  await q('.source').waitFor()
  await cyan()
  await click('閱讀')
  await cyan()
  for (const name of ['離線 HTML', '交互 HTML']) {
    await click('導出')
    const download = p.waitForEvent('download')
    await p.getByRole('menuitem', { name }).click()
    const file = join(home, name + '.html')
    await (await download).saveAs(file)
    const offline = await browser.newPage()
    await offline.context().setOffline(true)
    await offline.goto(pathToFileURL(file).href)
    await cyan(offline)
    if (name === '交互 HTML') {
      await offline.getByRole('button', { name: '明暗' }).click()
      await night(offline)
    }
    await offline.close()
  }
  await p.goto(base + '/?example=review&palette=1')
  await q('article h1').waitFor()
  assert.equal(await q('.paperAlbum').count(), 0)
  await cyan()
  assert.deepEqual(errors, [])
  console.log(
    'PASS · eight paper motifs, traditional seals, live trial and restore, day/night memory, offline colours',
  )
} catch (e) {
  await shot('papers-fail')
  throw e
} finally {
  await browser.close()
  await app.close()
  await rm(home, { recursive: true, force: true })
}
