import type { Table, RootContent } from 'mdast'
import type { ExtractedTable } from '../../types/document'
export function extractTable(
  raw: string,
  node: Table,
  id: string,
  title: string,
  index: number,
  render: (n: RootContent) => string,
): ExtractedTable {
  const count = node.children.reduce((w, r) => Math.max(w, r.children.length), 0)
  const cells = node.children.map((r) => Array.from({ length: count }, (_, i) => r.children[i]))
  const [headers, ...rows] = cells.map((row) =>
    row.map((cell) => {
      if (!cell?.children.length) return ''
      return raw.slice(cell.children[0].position!.start.offset, cell.children.at(-1)!.position!.end.offset)
    }),
  )
  const html = cells.map((row) =>
    row.map((c) =>
      c ? render({ type: 'paragraph', children: c.children }).replace(/^<p>|<\/p>$/g, '') : '',
    ),
  )
  return {
    id: 't' + index,
    blockId: id,
    index,
    title,
    headers,
    rows,
    html,
    alignments: headers.map((_, i) => node.align?.[i] ?? null),
  }
}
