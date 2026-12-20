import { chromium } from 'playwright-core'
import { server } from '../server/index.mjs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const app = await server()
const base = await app.listen({ port: 0, host: '127.0.0.1' })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
page.setDefaultTimeout(4400)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const q = (s) => page.locator(s)
const tab = (t) => q('.tab').filter({ hasText: t })
const shot = async (name, h = 109) => {
  await page.mouse.move(700, 117)
  await page.waitForTimeout(190)
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: join(process.env.SNAPSHOTS, name + '.png'),
      clip: { x: 0, y: 0, width: page.viewportSize().width, height: h },
    })
  const metrics = await q('.tab,.groupHead,.new,.actions button').evaluateAll((nodes) =>
    nodes.map((el) => {
      const r = el.getBoundingClientRect()
      return { height: r.height, y: r.y + r.height / 2 }
    }),
  )
  assert.ok(
    metrics.every((m) => Math.abs(m.y - metrics[0].y) <= 1),
    'misaligned toolbar',
  )
  assert.equal(
    new Set(await q('.tab,.groupHead').evaluateAll((nodes) => nodes.map((el) => el.offsetHeight))).size,
    1,
  )
  assert.ok(await q('header').evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.ok(
    await q('.tabs').evaluate((bar) => {
      const outer = bar.getBoundingClientRect()
      const visible = bar.querySelector('[aria-selected=true],.fold.current').getBoundingClientRect()
      return (
        outer.width < visible.width || (visible.left >= outer.left - 1 && visible.right <= outer.right + 1)
      )
    }),
    'selected file clips at ' + name,
  )
}
async function groupName(name) {
  await q('.groupLabel').first().dblclick()
  await q('.groupHead input').fill(name)
  await page.keyboard.press('Enter')
}
const open = async (names) =>
  q('input[type=file]')
    .first()
    .setInputFiles(
      names.map((name) => ({
        name: name + '.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# ' + name),
      })),
    )
try {
  await page.goto(process.env.FOLIO_LOCAL_URL || base)
  await q('article h1').waitFor()
  await shot('plain')
  const files = () => q('.tab span.truncate').allTextContents()
  const initial = await files()
  const pick = await tab('README').boundingBox()
  const dest = await tab('流形學習').boundingBox()
  const y = pick.y + pick.height / 2
  await page.mouse.move(pick.x + pick.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width - 9, y, { steps: 10 })
  await q('.tabLight[data-lit]').waitFor()
  await page.waitForTimeout(210)
  assert.ok((await q('.tabFlight').boundingBox()).width <= 30)
  assert.ok((await q('.tab[data-moving]').boundingBox()).width < pick.width * 0.92)
  assert.equal(await q('.dragHint,.toast:visible,.tabs [data-tab-id][title]').count(), 0)
  const left = await q('.tabLight').boundingBox()
  assert.ok(Math.abs(left.x - (dest.x + dest.width)) < 4)
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: join(process.env.SNAPSHOTS, 'drag.png'),
      clip: { x: 0, y: 0, width: 1440, height: 110 },
    })
  await page.mouse.move(dest.x + dest.width / 2, y, { steps: 3 })
  await q('[data-drop=join]').waitFor()
  assert.equal(await q('.tabLight[data-lit]').count(), 0)
  await page.waitForTimeout(210)
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: join(process.env.SNAPSHOTS, 'join.png'),
      clip: { x: 0, y: 0, width: 1440, height: 110 },
    })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await q('.tabFlight,.tabLight,.groupHead').count(), 0)
  assert.deepEqual(await files(), initial)
  assert.equal(await tab('流形學習').getAttribute('aria-selected'), 'true')
  console.log('PASS · compact drag icon, edge light, group highlight and cancel')
  await tab('實驗記錄').dragTo(tab('流形學習'))
  await groupName('機器學習')
  await shot('group')
  await q('.groupOptions').click()
  await shot('menu', 425)
  await page.getByRole('menuitem', { name: '紫色' }).click()
  assert.equal(await q('.groupHead').evaluate((el) => el.style.getPropertyValue('--hue')), '295')
  await shot('purple')
  await q('.groupLabel').click()
  await shot('collapsed')
  await q('.groupLabel').click()
  await groupName('本月所有需要重點閱讀的實驗報告')
  await open(['實驗 A', '實驗 B', '研究筆記'])
  await shot('many')
  await page.getByRole('button', { name: '切至夜間' }).click()
  await shot('dark')
  await groupName('機器學習')
  await open(['前期調研', '數據分析和實驗結果', '數據集', '參考文獻', '圖表', '未命名'])
  await q('.tabPicker').waitFor()
  await q('.tabPicker').click()
  await q('.fileItem').filter({ hasText: '流形學習' }).first().click()
  await shot('overflow')
  assert.equal(await tab('流形學習').getAttribute('aria-selected'), 'true')
  await page.getByRole('button', { name: '切至日間' }).click()
  for (const width of [1024, 768, 430, 390, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await shot('narrow' + width)
  }
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.goto(process.env.FOLIO_LOCAL_URL || base)
  await q('article h1').waitFor()
  await tab('實驗記錄').dragTo(tab('流形學習'))
  await groupName('機器學習')
  await q('.toast').waitFor({ state: 'hidden' })
  await shot('overview', 920)
  await shot('filebar', 54)
  assert.deepEqual(errors, [])
  console.log(
    'PASS · equal tab sizes, centered controls, rename, group color, collapse, dark, overflow, narrow widths',
  )
} catch (e) {
  if (process.env.SNAPSHOTS) await page.screenshot({ path: join(process.env.SNAPSHOTS, 'failed-tabs.png') })
  console.log(errors)
  throw e
} finally {
  await browser.close()
  await app.close()
}
