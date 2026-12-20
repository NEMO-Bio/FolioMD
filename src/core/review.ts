import type { DocumentBlock, TabDocument as Doc, ExtractedTable } from '../types/document'
import { diffLines } from 'diff'
export const seals = [
  ['著明白回奏', '請解釋底層機制，給出可核驗的推導步驟、依據和結論。'],
  ['詳呈隱情', '請列明隱含假設、適用邊界及可能失效的條件。'],
  ['另擬他法', '請提出兩種替代方案，對比優缺點、成本與風險。'],
  ['何出此言？', '請核實數據或引用的原始出處，標註可核驗的來源，無法證實的內容請明確說明。'],
  ['此處甚好', '請保留此處的核心思路與結構，後續修訂不要改動。'],
] as const
export const words = {
  open: '展卷',
  archive: '歸檔',
  notes: '朱批',
  edit: '御筆親改',
  ask: '朱批質詢',
  approve: '準',
  send: '發回重擬',
  new: '未閱',
  active: '批閱中',
  approved: '已準',
  rejectStamp: '駁',
  returned: '已發回',
  today: '起居注',
  cancel: '取消',
  commit: '落批',
  copy: '複製審閱意見',
  review: '案頭待批',
  empty: '尚無朱批',
  add: '添朱批',
  resolve: '已核',
  undo: '待核',
  confirm: '準奏',
  note: '寫下疑問，或點選一道短籤…',
  back: '再讀一遍',
  count: '批閱',
  edits: '親改',
  returns: '發回',
  remove: '刪除',
  change: '修改',
  save: '保存',
  done: '批閱記錄',
  summary: '審閱清單',
  at: '呈遞',
}
export type Note = {
  id: string
  anchor?: string
  reference: 'original' | 'draft'
  blockId: string
  kind: string
  line: number
  endLine: number
  quote: string
  section: string
  context: string
  comment: string
  resolved: boolean
  seal?: number
}
export type Review = {
  basis: string
  notes: Note[]
  started: number
  progress: number
  sender?: string
  reviewId?: string
  documentId?: string
  baseVersion?: string
  state?: 'approved' | 'returned'
  draft?: Note
  snapshot?: ExtractedTable[]
  submitted?: string
  pending?: string
}
export function initialReview(raw: string): Review {
  const sender = raw
    .match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
    ?.match(/^(?:agent|source|author|sender):\s*["']?([^"'\n\r]{1,60})["']?\s*$/im)?.[1]
  return { basis: raw, started: 0, progress: 0, notes: [], sender }
}
export function status(doc: Doc) {
  const r = doc.review
  return r?.state || (r && (r.notes.length || r.draft || doc.rawContent !== r.basis) ? 'active' : 'new')
}
export function sourceLabel(name: string) {
  if (/^(claude|claude code|claude-code)$/i.test(name)) return 'Claude 閣老'
  if (/^(codex|codex-cli|codex-mcp-client)$/i.test(name)) return 'Codex 侍郎'
  return name
}
export async function hash(raw: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
}
const lineBreaks = /\r\n?|\n/
export function noteAt(
  doc: Doc,
  b: DocumentBlock,
  text?: string,
  cell?: { row: number; col: number },
  span?: { endId?: string; occurrence?: number },
): Note {
  const table = doc.tables.find((t) => t.blockId === b.id)
  const sourceRow = cell && b.astNode.type === 'table' ? b.astNode.children[cell.row] : undefined
  const endBlock = doc.blocks.find((block) => block.id === span?.endId) || b
  const raw = doc.rawContent
    .slice(b.position.startOffset, endBlock.position.endOffset)
    .replace(/\r\n?/g, '\n')
  const quote =
    table && cell
      ? [table.rows[cell.row - 1]?.[0], table.headers[cell.col], table.rows[cell.row - 1]?.[cell.col]].join(
          ' · ',
        )
      : text || b.rawMarkdown.slice(0, 600)
  let index = text ? raw.indexOf(text) : -1
  for (let i = 0; index >= 0 && i < (span?.occurrence ?? 0); i++)
    index = raw.indexOf(quote, index + quote.length)
  const line =
    sourceRow?.position?.start.line ??
    b.position.startLine + (index < 0 ? 0 : raw.slice(0, index).split('\n').length - 1)
  const endLine = sourceRow
    ? line
    : index < 0
      ? endBlock.position.endLine
      : line + quote.split(lineBreaks).length - 1
  const context = sourceRow?.position
    ? doc.rawContent.slice(sourceRow.position.start.offset, sourceRow.position.end.offset)
    : raw.length <= 1200
      ? raw
      : raw.slice(Math.max(0, index - 300), Math.max(1200, index + 900))
  const section =
    doc.headings.findLast((h) => doc.blocks.find((bl) => bl.id === h.blockId)!.position.startLine <= line)
      ?.text || doc.title
  const origin = originalLines(doc.review.basis, doc.rawContent, line, endLine)
  return {
    id: crypto.randomUUID(),
    blockId: b.id,
    anchor: b.rawMarkdown.slice(0, 400),
    ...origin,
    kind: cell ? 'table_cell' : b.type,
    quote,
    context,
    section,
    comment: '',
    resolved: false,
  }
}
// Resolve unchanged passages against the source version even after earlier insertions.
// A passage written during review belongs to the draft and is labelled accordingly.
function originalLines(basis: string, raw: string, line: number, endLine: number) {
  let delta = 0
  const draft = { line, endLine, reference: 'draft' as const }
  if (raw !== basis) {
    const parts = diffLines(basis, raw, { timeout: 100, maxEditLength: 3000 })
    if (!parts) return draft
    let cursor = 1
    for (const part of parts) {
      if (cursor > endLine) break
      if (part.removed) {
        delta += part.count
        continue
      }
      if (part.added) {
        if (cursor + part.count > line) return draft
        delta -= part.count
      }
      cursor += part.count
    }
  }
  return { line: line + delta, endLine: endLine + delta, reference: 'original' as const }
}
export function relocate(n: Note, blocks: DocumentBlock[], before: DocumentBlock[]): Note {
  const existing = blocks.find((b) => b.id === n.blockId)
  if (!n.anchor || existing?.rawMarkdown.startsWith(n.anchor)) return n
  const exact = blocks.filter((b) => b.rawMarkdown.startsWith(n.anchor!))
  if (exact.length === 1) return { ...n, blockId: exact[0].id }
  const previous = before.find((b) => b.id === n.blockId)
  if (
    previous &&
    existing &&
    previous.type === existing.type &&
    blocks.length === before.length &&
    blocks.every((b, i) => b.type === before[i].type)
  )
    return { ...n, anchor: existing.rawMarkdown.slice(0, 400) }
  return { ...n, blockId: '' }
}
export function changes(before: string, after: string) {
  if (before === after) return []
  const diffs = diffLines(before, after, { timeout: 200, maxEditLength: 5000 })
  if (!diffs) throw Error('修改範圍較大，請先歸檔並分段審閱')
  const result: { line: number; newLine: number; before: string; after: string }[] = []
  let line = 1,
    newLine = 1,
    group: (typeof result)[number] | undefined
  for (const part of diffs) {
    if (!part.added && !part.removed) {
      line += part.count
      newLine += part.count
      group = undefined
      continue
    }
    if (!group) {
      group = { line, newLine, before: '', after: '' }
      result.push(group)
    }
    if (part.removed) {
      group.before += part.value
      line += part.count
    } else {
      group.after += part.value
      newLine += part.count
    }
  }
  return result
}
export function cellChanges(doc: Doc) {
  const result: { table: string; row: string; column: string; before: string; after: string }[] = []
  doc.review.snapshot?.forEach((t, i) => {
    const next = doc.tables[i]
    if (
      !next ||
      next.headers.length !== t.headers.length ||
      t.rows.length !== next.rows.length ||
      next.title !== t.title
    )
      return
    t.rows.forEach((row, r) =>
      row.forEach((before, c) => {
        const after = next.rows[r][c]
        if (before !== after)
          result.push({ table: t.title, row: row[0] || String(r + 1), column: t.headers[c], before, after })
      }),
    )
  })
  return result
}
export async function reportFor(doc: Doc, state: 'approved' | 'returned') {
  const r = doc.review
  return {
    status: state,
    title: doc.title,
    baseVersion: r.baseVersion || (await hash(r.basis)),
    version: await hash(doc.rawContent),
    instruction:
      state === 'approved'
        ? '本版已批准，請按確認的版本執行，遵守原任務的權限邊界。'
        : '請按本次批註和親改建議修訂，再次提交審閱。未批准執行。',
    changes: changes(r.basis, doc.rawContent),
    cells: cellChanges(doc),
    comments: r.notes.map(
      ({ line, endLine, reference, kind, quote, comment, section, context, resolved }) => ({
        line,
        endLine,
        reference,
        kind,
        quote,
        comment,
        section,
        context,
        resolved,
      }),
    ),
  }
}
export type Report = Awaited<ReturnType<typeof reportFor>>
export function prompt(report: Report) {
  return [
    report.title + ' · ' + report.instruction,
    '原稿 SHA-256 ' + report.baseVersion,
    ...report.comments.map(
      (n, i) =>
        i +
        1 +
        '. ' +
        n.section +
        (n.reference === 'draft' ? ' · 親改稿 L' : ' · L') +
        n.line +
        (n.line === n.endLine ? '' : '–' + n.endLine) +
        (n.resolved ? '（已核）' : '') +
        '\n> ' +
        n.quote +
        '\n' +
        n.comment,
    ),
    ...report.changes.map(
      (c) =>
        '原稿 L' +
        c.line +
        ' → 修訂 L' +
        c.newLine +
        '\n- ' +
        c.before.trimEnd() +
        '\n+ ' +
        c.after.trimEnd(),
    ),
  ].join('\n\n')
}
