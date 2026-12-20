import type { ExtractedTable } from '../../types/document'
const escapeCell = (s: string) =>
  s
    .trim()
    .replace(/\r?\n/g, '<br>')
    .replace(/(\\*)\|/g, (_, slashes: string) => slashes + (slashes.length % 2 ? '|' : '\\|'))
export function serializeTable(t: ExtractedTable) {
  const cells = [t.headers, ...t.rows].map((r) => r.map(escapeCell))
  const widths = t.headers.map((_, c) => cells.reduce((n, r) => Math.max(n, r[c]?.length ?? 0), 5))
  const lines = cells.map((r) => '| ' + widths.map((w, c) => (r[c] ?? '').padEnd(w)).join(' | ') + ' |')
  const rule = widths.map((w, c) => {
    const a = t.alignments[c]
    const l = a === 'left' || a === 'center',
      r = a === 'right' || a === 'center'
    return (l ? ':' : '') + '-'.repeat(w - Number(l) - Number(r)) + (r ? ':' : '')
  })
  lines.splice(1, 0, '| ' + rule.join(' | ') + ' |')
  return lines.join('\n')
}
export function asDelimited(t: ExtractedTable, delimiter: string) {
  return [t.headers, ...t.rows]
    .map((row) =>
      row
        .map((cell) => {
          const s = cell.replace(/\\\|/g, '|')
          if (delimiter === '\t') return s.replace(/[\r\n\t]/g, ' ')
          return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
        })
        .join(delimiter),
    )
    .join('\r\n')
}

// A plain cell edit replaces the original token, not the serialization of the table.
export function patchTable(
  block: import('../../types/document').DocumentBlock,
  t: ExtractedTable,
  data: string[][],
  align: ExtractedTable['alignments'],
) {
  const serialize = () => serializeTable({ ...t, headers: data[0], rows: data.slice(1), alignments: align })
  const node = block.astNode
  if (
    node.type !== 'table' ||
    data.length !== node.children.length ||
    align.length !== t.headers.length ||
    String(align) !== String(t.alignments)
  )
    return serialize()
  const base = block.position.startOffset
  let raw = block.rawMarkdown
  for (let i = data.length - 1; i >= 0; i--) {
    for (let j = data[i].length - 1; j >= 0; j--) {
      if (data[i][j] === (i ? t.rows[i - 1] : t.headers)[j]) continue
      const cell = node.children[i].children[j]
      if (!cell?.position) return serialize()
      const first = cell.children[0],
        last = cell.children.at(-1)
      const from = first?.position?.start.offset ?? cell.position.start.offset!
      const to = last?.position?.end.offset ?? cell.position.end.offset!
      let start = from - base,
        end = to - base
      if (!first) {
        const fragment = raw.slice(start, end)
        start += fragment.match(/^\|?[ \t]*/)?.[0].length || 0
        end = start
      }
      raw = raw.slice(0, start) + escapeCell(data[i][j]) + raw.slice(end)
    }
  }
  return raw
}
