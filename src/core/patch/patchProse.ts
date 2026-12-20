import { visit } from 'unist-util-visit'
import type { DocumentBlock } from '../../types/document'

// Prefer source spans to Markdown serialization when the DOM shape is unchanged.
// Ambiguous text, edits across tags and changes of formatting use the regular editor.
export function patchProse(block: DocumentBlock, original: string, edited: HTMLElement) {
  const before = document.createElement('div')
  before.innerHTML = original
  const after = edited.cloneNode(true) as HTMLElement
  for (const el of [before, after]) {
    el.querySelectorAll('.cjk-gap').forEach((n) => n.remove())
    el.normalize()
  }
  const text = (el: HTMLElement) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const values: string[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      values.push(node.textContent!)
      node.textContent = '.'
    }
    return values
  }
  const old = text(before),
    next = text(after)
  if (before.innerHTML !== after.innerHTML || old.length !== next.length) return
  const changed = old.map((_, i) => i).filter((i) => old[i] !== next[i])
  if (!changed.length) return block.rawMarkdown
  const raw = block.rawMarkdown
  const spans = new Set<string>()
  visit(block.astNode, 'text', (node) => {
    const start = node.position?.start.offset,
      end = node.position?.end.offset
    if (start !== undefined && end !== undefined)
      spans.add([start - block.position.startOffset, end - block.position.startOffset].join('/'))
  })
  const edits: { start: number; end: number; value: string }[] = []
  for (const i of changed) {
    const literal = old[i],
      value = next[i].replaceAll('\u00a0', ' ')
    if (
      !literal ||
      !value ||
      /[\r\n]/.test(literal + value) ||
      /[\\*\[\]<>_~$|]/.test(value) ||
      value.includes('`')
    )
      return
    const start = raw.indexOf(literal)
    if (
      start < 0 ||
      start !== raw.lastIndexOf(literal) ||
      old.indexOf(literal) !== old.lastIndexOf(literal)
    )
      return
    const end = start + literal.length
    if (!spans.has([start, end].join('/')) || start < (edits.at(-1)?.end ?? 0)) return
    edits.push({ start, end, value })
  }
  let result = raw
  for (const { start, end, value } of edits.reverse())
    result = result.slice(0, start) + value + result.slice(end)
  return result
}
