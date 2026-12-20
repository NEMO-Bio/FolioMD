import type {
  TabDocument as Doc,
  ExtractedFigure,
  ExtractedTable,
  DocumentBlock,
} from '../../types/document'
import { toString } from 'mdast-util-to-string'
export type Passage = {
  id: string
  title: string
  text: string
  line: number
  section: string
  selection?: boolean
}
export type Attachment = {
  id: string
  name: string
  line: number
  section: string
  figure?: ExtractedFigure
  table?: ExtractedTable
  code?: DocumentBlock
}
export type SelectionQuote = { id: string; text: string; endId?: string; occurrence?: number }
export function extract(doc: Doc, selection?: SelectionQuote) {
  const name = doc.headings.find((h) => h.depth === 1)?.text || doc.title.replace(/\.[^.]+$/, '')
  let title = name,
    section = ''
  const passages: Passage[] = [],
    assets: Attachment[] = []
  const figures = new Map<string, ExtractedFigure[]>()
  for (const f of doc.figures) figures.set(f.blockId, [...(figures.get(f.blockId) || []), f])
  const tables = new Map(doc.tables.map((t) => [t.blockId, t]))
  for (const b of doc.blocks) {
    const line = b.position.startLine
    if (b.depth) {
      title = toString(b.astNode)
      section = b.id
    }
    if (selection && b.id === selection.id)
      passages.unshift({ id: 'quote', title, section, line, text: selection.text, selection: true })
    if (['paragraph', 'blockquote', 'list'].includes(b.type)) {
      const text = (
        b.astNode.type === 'list'
          ? b.astNode.children.map((n) => toString(n)).join('\n')
          : toString(b.astNode)
      )
        .replace(/^\[!\w+\]\s*/, '')
        .trim()
      if (text && !/^(?:附?表|Table)\s*\d+[\s.：:｜|—-]/i.test(text))
        passages.push({ id: b.id, title, section, line, text })
    }
    for (const f of figures.get(b.id) || [])
      assets.push({ id: f.id, section, line, name: f.caption || f.alt || '圖 ' + f.index, figure: f })
    const t = tables.get(b.id)
    if (t) assets.push({ id: t.id, section, line, name: t.title, table: t })
    if (b.type === 'code')
      assets.push({ id: b.id, section, line, name: b.meta || b.lang || '代碼', code: b })
  }
  if (!passages.length)
    passages.push({
      id: 'fallback',
      title: name,
      line: assets[0]?.line || 1,
      section: assets[0]?.section || '',
      text: assets[0]?.name || '',
    })
  return { name, passages, assets }
}
export function nearest(p: Passage, assets: Attachment[]) {
  return (
    assets
      .filter((a) => a.section === p.section)
      .sort((a, b) => Math.abs(a.line - p.line) - Math.abs(b.line - p.line))[0]?.id || ''
  )
}
