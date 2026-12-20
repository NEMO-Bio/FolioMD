import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
const target = process.env.SNAPSHOTS || (await mkdtemp(join(tmpdir(), 'folio-screens-')))
console.log(target)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 950 } })
p.on('pageerror', (e) => console.log(e.stack))
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 500))
})
await p.goto(process.env.URL || 'http://127.0.0.1:5173/')
await p.waitForSelector('h1', { timeout: 20000 }).catch(() => {})
await p.waitForTimeout(900)
console.log(
  await p
    .locator('body')
    .innerText()
    .then((s) => s.slice(0, 280)),
)
for (const [file, width, height] of [
  ['screen', 1440, 950],
  ['small', 1280, 800],
  ['phone', 390, 844],
]) {
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(160)
  await p.screenshot({ path: join(target, file + '.png') })
}
await browser.close()
