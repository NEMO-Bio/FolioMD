import type { SourcePosition } from '../../types/document'
export const eolOf = (s: string) => s.match(/\r\n?|\n/)?.[0] ?? '\n'
export const decode = (data: BufferSource) =>
  new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }).decode(data)
export const toLF = (s: string) => s.replace(/\r\n?/g, '\n')
export function applyBlockPatch(raw: string, p: SourcePosition, value: string) {
  const { startOffset: start, endOffset: end } = p
  if (start < 0 || start > end || end > raw.length) throw Error('無效的區塊位置')
  const old = raw.slice(start, end)
  if (toLF(old) === toLF(value)) return raw
  // Changing one value must not normalize the newlines of its neighbours.
  const endings = old.match(/\r\n?|\n/g) || []
  if ((value.match(/\r\n?|\n/g) || []).length === endings.length) {
    let i = 0
    return raw.slice(0, start) + value.replace(/\r\n?|\n/g, () => endings[i++]) + raw.slice(end)
  }
  const eol = /[\r\n]/.test(old) ? eolOf(old) : eolOf(raw)
  return raw.slice(0, start) + toLF(value).replace(/\n$/, '').replace(/\n/g, eol) + raw.slice(end)
}
// CodeMirror indices are UTF-16 offsets in an LF-only projection.
export function rawOffset(raw: string, offset: number) {
  let i = raw.indexOf('\r\n')
  while (i >= 0 && i < offset) {
    offset++
    i = raw.indexOf('\r\n', i + 2)
  }
  return offset
}
export function editSource(raw: string, changes: { from: number; to: number; insert: string }[]) {
  const eol = eolOf(raw)
  let end = 0,
    result = ''
  for (const c of changes) {
    result += raw.slice(end, rawOffset(raw, c.from)) + toLF(c.insert).replace(/\n/g, eol)
    end = rawOffset(raw, c.to)
  }
  return result + raw.slice(end)
}
