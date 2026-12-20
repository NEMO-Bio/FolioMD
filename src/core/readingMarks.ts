import { useLayoutEffect, useEffect } from 'react'
import type { ReadingMark, TabDocument } from '../types/document'
import { update, current, notify } from '../store/workspace'

type Part = ReadingMark['parts'][number]
export const colors = { gold: '黃色', mint: '綠色', sky: '藍色', pink: '粉色' } as const
const canHighlight = () => 'highlights' in CSS && typeof Highlight === 'function'
const prose = (id: string) => document.getElementById(id)?.querySelector<HTMLElement>('.prose')

function offset(root: HTMLElement, node: Node, pos: number) {
  const before = new Range()
  before.selectNodeContents(root)
  before.setEnd(node, pos)
  return before.toString().length
}

// Keep offsets in rendered text, independent of line wrapping and inline Markdown.
export function selectedParts(range: Range) {
  const parts: Part[] = []
  const block = (node: Node) =>
    (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('article .prose')
  const start = block(range.startContainer)
  const end = block(range.endContainer)
  if (!start || !end) return parts
  const blocks = start === end ? [start] : document.querySelectorAll<HTMLElement>('article .prose')
  for (const root of blocks) {
    if (!range.intersectsNode(root)) continue
    const blockId = root.closest('[data-block]')!.id
    const source = root.textContent || ''
    const from = root === start ? offset(root, range.startContainer, range.startOffset) : 0
    const to = root === end ? offset(root, range.endContainer, range.endOffset) : source.length
    const text = source.slice(from, to)
    if (text.trim()) parts.push({ blockId, from, to, text })
  }
  return parts
}
function toRange(part: Part) {
  const root = prose(part.blockId)
  if (!root || root.textContent?.slice(part.from, part.to) !== part.text) return
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const r = new Range()
  let pos = 0
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const next = pos + (node.textContent?.length || 0)
    if (pos <= part.from && part.from < next) r.setStart(node, part.from - pos)
    if (part.to <= next) {
      r.setEnd(node, part.to - pos)
      return r
    }
    pos = next
  }
}
export function locateMark(mark: ReadingMark) {
  const range = toRange(mark.parts[0])
  const reader = document.querySelector('.reader')
  if (!range || !reader) return
  reader.scrollBy({
    top: range.getBoundingClientRect().top - reader.getBoundingClientRect().top - reader.clientHeight * 0.3,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}

export const intersects = (mark: ReadingMark, parts: Part[]) =>
  mark.parts.some((p) => parts.some((q) => p.blockId === q.blockId && p.to > q.from && p.from < q.to))

// Only offsets and colors are persisted. No article text, filename or quotation
// is stored. Use a different key for every content version and file identity.
async function storageKey(doc: TabDocument) {
  try {
    const data = new TextEncoder().encode((doc.filePath || doc.title) + '\0' + doc.rawContent)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
    return 'folio:marks:v1:' + Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return ''
  }
}
function writeMarks(key: string, marks: ReadingMark[]) {
  try {
    if (!key) throw Error()
    if (marks.length)
      localStorage.setItem(
        key,
        JSON.stringify(marks, (k, v) => (k === 'text' ? undefined : v)),
      )
    else localStorage.removeItem(key)
  } catch {
    notify('瀏覽器無法保存標記，本次僅在標籤頁內保留')
  }
}
function restore(key: string, previous: ReadingMark[]) {
  let marks = previous
  try {
    const data = key && localStorage.getItem(key)
    const parsed = data && JSON.parse(data)
    if (Array.isArray(parsed)) marks = parsed
  } catch {
    /* Use in-memory ranges if storage is unavailable. */
  }
  const restored: ReadingMark[] = []
  for (const mark of marks) {
    if (
      !mark ||
      typeof mark.id !== 'string' ||
      !Object.hasOwn(colors, mark.color) ||
      !Array.isArray(mark.parts)
    )
      continue
    const parts: Part[] = []
    for (const part of mark.parts) {
      if (
        !part ||
        typeof part.blockId !== 'string' ||
        !Number.isInteger(part.from) ||
        !Number.isInteger(part.to) ||
        part.from < 0 ||
        part.to <= part.from
      )
        continue
      const content = prose(part.blockId)?.textContent || ''
      const text = content.slice(part.from, part.to)
      if (!text.trim() || part.to > content.length || (part.text && part.text !== text)) continue
      parts.push({ ...part, text })
    }
    if (parts.length) restored.push({ ...mark, parts })
  }
  return restored
}
export function paintParts(doc: TabDocument, parts: Part[], color?: ReadingMark['color']) {
  const kept = doc.marks.filter((m) => !intersects(m, parts))
  changeMarks(doc, color ? [...kept, { id: crypto.randomUUID(), color, parts }] : kept)
}
export function changeMarks(doc: TabDocument, marks: ReadingMark[]) {
  if (!canHighlight()) return notify('當前瀏覽器不支持高亮，請使用新版瀏覽器')
  update(doc.id, { marks })
  if (doc.markKey !== undefined) writeMarks(doc.markKey, marks)
}
export function useReadingMarks(doc?: TabDocument) {
  useEffect(() => {
    if (!doc || doc.mode !== 'read' || doc.parseStatus !== 'ready' || doc.markKey !== undefined) return
    let cancelled = false
    void storageKey(doc).then((key) => {
      const latest = current()
      if (
        cancelled ||
        !latest ||
        latest.id !== doc.id ||
        latest.revision !== doc.revision ||
        latest.mode !== 'read'
      )
        return
      const marks = latest.marks !== doc.marks ? latest.marks : restore(key, latest.marks)
      update(doc.id, { marks, markKey: key })
      if (latest.marks.length && marks.length) writeMarks(key, marks)
    })
    return () => {
      cancelled = true
    }
  }, [doc?.id, doc?.mode, doc?.parseStatus, doc?.revision, doc?.markKey])
  useLayoutEffect(() => {
    if (!doc || doc.mode !== 'read' || !canHighlight() || doc.parseStatus !== 'ready') return
    const highlights = new Map<string, Highlight>()
    for (const mark of doc.marks) {
      const name = 'folio-' + mark.color
      const h = highlights.get(name) || new Highlight()
      for (const piece of mark.parts) {
        const r = toRange(piece)
        if (r) h.add(r)
      }
      highlights.set(name, h)
    }
    highlights.forEach((h, name) => CSS.highlights.set(name, h))
    return () => highlights.forEach((_, name) => CSS.highlights.delete(name))
  }, [doc?.id, doc?.mode, doc?.parseStatus, doc?.blocks, doc?.marks])
}
