import { notify, activePaper, get } from '../store/workspace'
import { dataUrl } from './export'
// Translate document structure into a portable fragment with no dependency on app CSS.
async function prepare() {
  const { bg, panel, ink, primary, border, mute } = activePaper(get()).colors
  const styles: Record<string, string> = {
    section: 'margin:0 0 20px;',
    h1: `font-size:28px;line-height:1.44;font-weight:700;color:${ink};margin:6px 0 24px;`,
    h2: `font-size:22px;line-height:1.55;color:${primary};border-bottom:1px solid ${border};padding-bottom:8px;margin:34px 0 15px;`,
    h3: `font-size:18px;line-height:1.65;color:${primary};margin:26px 0 10px;`,
    p: 'font-size:16px;line-height:1.95;letter-spacing:0.03em;margin:0 0 16px;',
    blockquote: `border-left:2px solid ${primary};padding:14px 18px;background:${panel};margin:20px 0;color:${ink};`,
    strong: 'font-weight:700;',
    a: `color:${primary};text-decoration:underline;`,
    li: 'margin:8px 0;line-height:1.8;',
    img: 'display:block;width:auto;max-width:100%;height:auto;margin:0 auto;',
    figure: 'margin:24px 0;',
    figcaption: `font-size:13px;color:${mute};line-height:1.7;text-align:center;margin-top:8px;`,
    pre: `white-space:pre-wrap;word-break:break-all;font-size:13px;line-height:1.7;font-family:inherit;background:${panel};padding:14px;`,
    code: `font-family:inherit;font-size:0.9em;background:${panel};`,
    table: `border-collapse:collapse;border-top:1.5px solid ${ink};border-bottom:1.5px solid ${ink};font-variant-numeric:tabular-nums lining-nums;font-size:13px;line-height:1.55;width:100%;`,
    th: `background:${panel};font-weight:600;padding:8px;border-bottom:0.5px solid ${mute};`,
    td: 'padding:8px;border:0;',
  }
  const article = document.querySelector('article')!.cloneNode(true) as HTMLElement
  if (article.querySelector('.imageError,.editing')) throw Error('請等圖片加載並完成編輯後重試')
  article
    .querySelectorAll(
      '.viewOnly,.meta,.boxTools,.editBlock,.bubble,.expand,.zoomHint,.cjk-gap,svg,.callname,script',
    )
    .forEach((el) => el.remove())
  article.querySelectorAll('button').forEach((el) => el.replaceWith(...el.childNodes))
  article.querySelectorAll('.katex').forEach((el) => {
    const tex = el.querySelector('annotation')?.textContent
    if (tex) {
      const delim = el.closest('.katex-display') ? '$$' : '$'
      el.replaceWith(delim + tex + delim)
    }
  })
  article.querySelectorAll('figcaption b').forEach((el) => el.append('　'))
  article.querySelectorAll('*').forEach((el) => {
    const align = el instanceof HTMLElement ? el.style.textAlign : ''
    for (const { name } of Array.from(el.attributes))
      if (!['alt', 'href', 'src', 'start', 'checked', 'type', 'disabled'].includes(name))
        el.removeAttribute(name)
    const style = (styles[el.localName] || '') + (align ? 'text-align:' + align + ';' : '')
    if (style) el.setAttribute('style', style)
  })
  await Promise.all(
    Array.from(article.querySelectorAll('img')).map(async (img) => {
      if (!img.src) throw Error('有圖片未加載，請檢查文件夾')
      if (
        !/^(data:|https?:\/\/(?!127\.0\.0\.1|localhost))/.test(img.src) ||
        img.src.startsWith(location.origin + '/')
      )
        img.src = await dataUrl(img.src)
    }),
  )
  const html =
    `<section style="color:${ink};background:${bg};line-height:1.9;font-size:16px;font-family:Newsreader,Source Han Serif SC,Songti SC,STSong,Noto Serif CJK SC,Noto Serif SC,SimSun,serif;">` +
    article.innerHTML +
    '</section>'
  const plain = Array.from(article.children, (el) => el.textContent?.trim())
    .filter(Boolean)
    .join('\n\n')
  return { html, plain }
}
export async function copyArticle() {
  try {
    const prepared = prepare()
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': prepared.then(({ html }) => new Blob([html], { type: 'text/html' })),
        'text/plain': prepared.then(({ plain }) => new Blob([plain], { type: 'text/plain' })),
      }),
    ])
    notify('已複製排版，請在目標平臺檢查圖片和公式')
  } catch {
    notify('複製未完成，請檢查剪貼板權限與圖片加載狀態')
  }
}
