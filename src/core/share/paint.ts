import type { Paper } from '../papers'
import { numericColumn } from '../visual/table'
import type { Passage, Attachment } from './excerpts'
import type { PageStyle } from '../../types/document'
const sans =
  '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC","Hiragino Sans GB",sans-serif'
const mono = '"JetBrains Mono Variable",monospace'
const serif =
  '"Newsreader Variable","Source Han Serif SC","Songti SC","STSong","Noto Serif CJK SC","Noto Serif SC","SimSun",serif'
export async function paint(
  canvas: HTMLCanvasElement,
  style: PageStyle,
  theme: Paper,
  source: string,
  p: Passage,
  a?: Attachment,
  imgSrc?: string,
  columns: number[] = [],
) {
  const seal = new Image()
  seal.src = import.meta.env.BASE_URL + 'folio.svg'
  await Promise.all([document.fonts.ready, seal.decode(), document.fonts.load('26px ' + mono)])
  const img = imgSrc ? new Image() : null
  if (img && imgSrc) {
    img.crossOrigin = 'anonymous'
    img.src = imgSrc
    await img.decode()
  }
  const ctx = canvas.getContext('2d')!
  canvas.width = 1080
  canvas.height = 1440
  const { primary: accent, ink, mute: muted, bg: paper, border, bar, panel } = theme.colors
  const heading = style === 'dev' ? sans : serif
  const detail = style === 'dev' ? mono : heading
  const notes = new Set<string>()
  function box(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function font(size: number, weight: number, family = heading) {
    ctx.font = weight + ' ' + size + 'px ' + family
  }
  function draw(text: string, x: number, y: number, c: string, align: CanvasTextAlign = 'left') {
    ctx.textAlign = align
    ctx.fillStyle = c
    ctx.fillText(text, x, y)
  }
  function lines(s: string, w: number, n: number, warning = '') {
    const result: string[] = []
    let current = ''
    for (const segment of s.match(/[A-Za-z0-9_./+-]+|[^]/gu) || []) {
      for (const part of ctx.measureText(segment).width > w ? [...segment] : [segment]) {
        if (part === '\r') continue
        if (part === '\n' || ctx.measureText(current + part).width > w) {
          const opener =
            part !== '\n' && current.length > 1 && /[（“【《「]$/.test(current) ? current.slice(-1) : ''
          const closer =
            part !== '\n' && /^[，。！？；：、）”】》」]/.test(part) && current.length > 1
              ? Array.from(current).at(-1)!
              : ''
          const carry = opener || closer
          if (carry) current = current.slice(0, -carry.length)
          result.push(current.trimEnd())
          current = carry
          if (result.length >= n) {
            let chars = Array.from(result[n - 1])
            while (ctx.measureText(chars.join('') + '…').width > w) chars.pop()
            result[n - 1] = chars.join('') + '…'
            if (warning) notes.add(warning)
            return result
          }
        }
        if (part !== '\n') current += part
      }
    }
    if (current) result.push(current.trimEnd())
    return result
  }
  const x = 78,
    w = 924
  box(0, 0, 1080, 1440, paper)
  ctx.drawImage(seal, x, 74, 46, 46)
  font(32, 720, serif)
  draw('冊頁', 138, 110, ink)
  font(22, 510, detail)
  draw(
    { journal: '閱讀', dev: '開發' }[style] + '   /   ' + String(p.line).padStart(3, '0'),
    1002,
    110,
    accent,
    'right',
  )
  box(x, 151, w, 1, border)
  const headingSize = p.title.length > 18 ? 61 : 75
  font(headingSize, 730, heading)
  const heads = lines(p.title, w, 2, '標題已節選')
  heads.forEach((s, i) => draw(s, x - 3, 264 + i * 86, ink))
  const top = 264 + (heads.length - 1) * 86
  if (!a) {
    font(133, 700, heading)
    draw('“', x - 4, top + 207, accent)
  }
  const start = top + (a ? 93 : 276),
    max = a ? 742 : 1230
  let body: string[] = [],
    size = a ? 39 : 54,
    leading = 0
  for (; size >= (a ? 31 : 35); size -= 2) {
    font(size, 400, heading)
    leading = Math.round(size * 1.67)
    body = lines(p.text, w, 80)
    if (start + leading * (body.length - 1) <= max) break
  }
  if (start + leading * (body.length - 1) > max)
    body = lines(p.text, w, 1 + Math.floor((max - start) / leading), '正文已節選')
  body.forEach((s, i) => draw(s, x, start + i * leading, ink))
  if (a) {
    const y = Math.max(575, start + Math.max(0, body.length - 1) * leading + 70),
      h = 1153 - y
    box(x, y, w, h, bar)
    if (img) {
      const scale = Math.min((w - 34) / img.naturalWidth, (h - 32) / img.naturalHeight)
      const dw = img.naturalWidth * scale,
        dh = img.naturalHeight * scale
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
    }
    if (a.table) {
      const t = a.table,
        cols = columns.length,
        maxRows = Math.max(2, Math.min(7, Math.floor((h - 24) / 61)))
      const data = [t.headers, ...t.rows.slice(0, maxRows - 1)]
      if (t.headers.length > cols) notes.add('已選取 ' + cols + ' 列')
      if (t.rows.length > maxRows - 1) notes.add('僅顯示前 ' + (data.length - 1) + ' 行數據')
      const rowHeight = Math.min((h - 24) / data.length, 90),
        rowY = y + (h - data.length * rowHeight) / 2
      const cw = (w - 48) / cols
      const numeric = columns.map((index) => !!numericColumn(t, index))
      data.forEach((row, i) => {
        const top = rowY + i * rowHeight
        if (!i) {
          box(x + 24, top, w - 48, rowHeight, panel)
          box(x + 24, top, w - 48, 3, ink)
          box(x + 24, top + rowHeight - 1, w - 48, 1, muted)
        }
        columns.forEach((index, j) => {
          const right = numeric[j]
          font(26, i ? 470 : 610, right && i ? mono : heading)
          const cell = row[index]
          const s =
            lines(cell.replace(/\\\|/g, '|').replace(/[`*]/g, ''), cw - 24, 1, '個別單元格已節選')[0] || ''
          draw(
            s,
            x + 36 + j * cw + (right ? cw - 24 : 0),
            top + rowHeight * 0.5 + 9,
            ink,
            right ? 'right' : 'left',
          )
        })
        if (i === data.length - 1) box(x + 24, top + rowHeight - 3, w - 48, 3, ink)
      })
    }
    if (a.code) {
      box(x, y, w, h, theme.dark ? bar : ink)
      font(24, 450, mono)
      const data = a.code.data?.split('\n') || [],
        n = Math.floor((h - 46) / 38)
      if (data.length > n) notes.add('代碼只顯示前 ' + n + ' 行')
      data.slice(0, n).forEach((line, i) => {
        draw(String(i + 1).padStart(2, '0'), x + 22, y + 49 + i * 38, theme.dark ? muted : border)
        draw(
          lines(line.replaceAll('\t', '    '), w - 112, 1, '代碼行已節選')[0] || '',
          x + 81,
          y + 49 + i * 38,
          theme.dark ? ink : paper,
        )
      })
    }
    const tag = a.name.match(/^(附?[图圖]|表)\s*(\d+)[\s.:：｜|—-]+/)
    const kind = tag ? tag[1] + ' ' + tag[2] : a.table ? '表格' : a.code ? '代碼' : '插圖'
    box(504, 1175, 72, 1, muted)
    font(26, 480)
    const excerpt =
      (a.table || a.code) && [...notes].some((n) => /選取|數據|單元格|代碼/.test(n)) ? '（節選）' : ''
    const label = lines(kind + '　' + excerpt + a.name.slice(tag?.[0].length || 0), w, 2, '圖注已節選')
    label.forEach((s, i) => draw(s, 540, 1222 + i * 40, muted, 'center'))
  }
  box(x, 1302, w, 1, border)
  font(24, 530)
  draw(lines(source, 640, 1, '來源標題已節選')[0] || '', x, 1362, muted)
  font(21, 500, detail)
  draw('L' + p.line + (a && a.line !== p.line ? '  +  L' + a.line : ''), 1002, 1362, accent, 'right')
  return [...notes]
}
