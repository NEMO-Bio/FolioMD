import script from './share/reader.js?raw'
import readerCSS from './share/reader.css?raw'
import { downloadText, notify } from '../store/workspace'
import type { ExtractedTable as Table } from '../types/document'
export const dataUrl = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw Error()
  const blob = await res.blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
async function bundledStyles() {
  const rules = Array.from(document.styleSheets).flatMap((s) => {
    try {
      return Array.from(s.cssRules)
    } catch {
      return []
    }
  })
  const styles = await Promise.all(
    rules.map(async (r) => {
      if (!(r instanceof CSSFontFaceRule)) return r.cssText.includes('url(') ? '' : r.cssText
      const match = r.cssText.match(/url\(["']?([^"')]+\.woff2)["']?\)/i)
      if (!match) return ''
      const url = new URL(match[1], r.parentStyleSheet?.href || location.href)
      if (url.origin !== location.origin) return ''
      if (/inter-|jetbrains-mono-/.test(url.pathname) && !url.pathname.includes('-latin-')) return ''
      try {
        const css = r.cssText.replace(match[1], await dataUrl(url.href))
        return css.replace(/,\s*url\([^)]+\)(\s*format\([^)]+\))?/g, '')
      } catch {
        return ''
      }
    }),
  )
  return styles.join('\n').replace(/<\/style/gi, '<\\/style')
}
export async function exportHTML(title: string, interactive = false) {
  const reader = document.querySelector('.workarea')
  const article = reader?.querySelector('article')?.cloneNode(true) as HTMLElement | null
  if (!reader || !article) return
  const name = title.replace(/\.[^.]+$/, '')
  const out = document.implementation.createHTMLDocument(name)
  out.documentElement.lang = 'zh-Hant'
  out.documentElement.dataset.theme = document.documentElement.dataset.theme
  out.documentElement.dataset.paperLight = document.documentElement.dataset.paperLight
  out.documentElement.dataset.paperDark = document.documentElement.dataset.paperDark
  out.head.insertAdjacentHTML(
    'afterbegin',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'">',
  )
  const style = out.createElement('style')
  const main = out.createElement('main')
  main.setAttribute('style', reader.getAttribute('style') || '')
  main.className = ['wide', 'journal', 'dev'].filter((s) => reader.classList.contains(s)).join(' ')
  article
    .querySelectorAll('.viewOnly,.editBlock,.boxTools,.zoomHint,.expand,.bubble,script,iframe,th svg')
    .forEach((el) => el.remove())
  article.querySelectorAll('[data-annotated],.notePulse').forEach((el) => {
    el.removeAttribute('data-annotated')
    el.classList.remove('notePulse')
  })
  article.querySelectorAll('.byline').forEach((el) => el.remove())
  article.querySelectorAll('.folded').forEach((el) => el.classList.remove('folded'))
  article.querySelectorAll('button').forEach((btn) => btn.replaceWith(...btn.childNodes))
  article.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'))
  article.querySelectorAll('[data-row]').forEach((el) => {
    el.removeAttribute('title')
    el.removeAttribute('data-row')
    el.removeAttribute('data-col')
  })
  const images = Array.from(article.querySelectorAll('img'))
  if (article.querySelector('.imageError,.rawEdit,.cell') || images.some((im) => !im.getAttribute('src'))) {
    notify('請先完成編輯並確認所有圖片已載入')
    return
  }
  try {
    notify('正在打包字體與插圖…')
    const css = bundledStyles()
    await Promise.all(
      images.map(async (img) => {
        if (!img.src.startsWith('data:')) img.src = await dataUrl(img.src)
      }),
    )
    style.textContent =
      (await css) +
      '\nbody{margin:0}main{container:reader / inline-size}figure img{max-width:100%;display:block;margin:auto;background:var(--bar);border-radius:2px}.tableScroll{max-height:none}th{white-space:nowrap}'
    out.head.append(style)
    main.append(article)
    out.body.append(main)
    if (interactive) {
      const nonce = crypto.randomUUID().replaceAll('-', '')
      const csp = out.head.querySelector('meta[http-equiv]') as HTMLMetaElement
      csp.content += "; script-src 'nonce-" + nonce + "'; base-uri 'none'; form-action 'none'"
      const runtime = out.createElement('script')
      runtime.setAttribute('nonce', nonce)
      runtime.textContent = script
      style.append(readerCSS)
      out.body.append(runtime)
    }
    downloadText(
      '<!DOCTYPE html>\n' + out.documentElement.outerHTML,
      name + (interactive ? '-interactive' : '') + '.html',
      'text/html',
    )
    notify(interactive ? '已導出交互 HTML' : '已導出離線 HTML')
  } catch {
    notify('有圖片無法嵌入，請確認來源允許下載')
  }
}
export function toLatex(t: Table) {
  const escapes: Record<string, string> = {
    '\\': '\\textbackslash{}',
    '~': '\\textasciitilde{}',
    '^': '\\textasciicircum{}',
  }
  const tex = (value: string) =>
    value.replace(/\\\|/g, '|').replace(/[\\{}_$%#&~^]/g, (v) => escapes[v] || '\\' + v)
  const line = (r: string[]) => r.map(tex).join(' & ') + ' \\\\'
  return [
    '\\begin{tabular}{' + t.alignments.map((a) => (a ? a[0] : 'l')).join('') + '}',
    '\\hline',
    line(t.headers),
    '\\hline',
    ...t.rows.map(line),
    '\\hline',
    '\\end{tabular}',
  ].join('\n')
}
