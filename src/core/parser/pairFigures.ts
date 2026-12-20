import { fromHtml } from 'hast-util-from-html'
import { visit } from 'unist-util-visit'
import { toString } from 'mdast-util-to-string'
import type { Definition, RootContent } from 'mdast'
import type { ExtractedFigure } from '../../types/document'
export const captionPattern = /^(?:附?[图圖]|Figure|Fig\.?|Scheme|Chart)\s*\d*[\s:：.\-—]/i
export function isCaption(n?: RootContent) {
  if (n?.type !== 'paragraph') return false
  const s = toString(n).trim()
  return (
    captionPattern.test(s) ||
    (s.length < 300 && n.children.length === 1 && n.children[0].type === 'emphasis')
  )
}
type Figure = Omit<ExtractedFigure, 'index' | 'blockId' | 'id'>
export function getPictures(node: RootContent, defs: Map<string, Definition>) {
  const pictures: Figure[] = []
  const add = (src: string, alt = '', title = '', caption = '') => {
    const name = /\.(?:png|jpe?g|svg|gif|webp|avif|bmp)$/i.test(alt) ? '' : alt
    pictures.push({
      src,
      alt,
      caption: caption || title || name,
      captionSource: caption ? 'figcaption' : title ? 'title' : name ? 'alt' : 'none',
    })
  }
  visit(node, (n) => {
    if (n.type === 'image') add(n.url, n.alt || '', n.title || '')
    if (n.type === 'imageReference') {
      const ref = defs.get(n.identifier)
      if (ref) add(ref.url, n.alt || '', ref.title || '')
    }
    if (n.type === 'html' && /<img\s/i.test(n.value)) {
      const fragment = fromHtml(n.value, { fragment: true })
      let caption = ''
      visit(fragment, 'element', (el) => {
        if (el.tagName === 'figcaption') caption = toString(el).trim()
      })
      visit(fragment, 'element', (el) => {
        if (el.tagName === 'img' && el.properties.src)
          add(
            String(el.properties.src),
            String(el.properties.alt || ''),
            String(el.properties.title || ''),
            caption,
          )
      })
    }
  })
  if (node.type === 'code' && node.lang?.toLowerCase() === 'mermaid')
    pictures.push({ diagram: node.value, src: '', alt: 'Mermaid', caption: '', captionSource: 'none' })
  return pictures
}
