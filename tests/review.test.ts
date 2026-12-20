import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument } from '../src/core/parser/parseDocument.ts'
import { patchTable } from '../src/core/patch/serializeTable.ts'
import { applyBlockPatch } from '../src/core/patch/applyBlockPatch.ts'
import { initialReview, noteAt, changes, relocate, reportFor, sourceLabel } from '../src/core/review.ts'
import type { TabDocument } from '../src/types/document.ts'
const makeDoc = (raw: string, basis = raw) =>
  ({
    ...parseDocument(raw),
    title: 'test.md',
    rawContent: raw,
    review: initialReview(basis),
  }) as TabDocument
test('table changes preserve untouched cells, mixed newlines, pipes and empty cells', () => {
  const raw = '\uFEFF# 複核\n\n|A|B|C|\r\n|:-|:-:|-:|\n|**a**|  |c\\|d|\r\n|甲|0.8|end|\n\n<!--keep-->\r\n'
  const d = makeDoc(raw),
    b = d.blocks.find((b) => b.type === 'table')!,
    t = d.tables[0]
  const data = structuredClone([t.headers, ...t.rows])
  data[1][1] = 'x|y'
  data[2][1] = '0.9'
  const patched = applyBlockPatch(raw, b.position, patchTable(b, t, data, t.alignments))
  assert.equal(patched, raw.replace('|  |', '|  x\\|y|').replace('0.8', '0.9'))
  assert.deepEqual(parseDocument(patched).tables[0].rows[0], ['**a**', 'x\\|y', 'c\\|d'])
})
test('metadata and wiki links are display-only, including local image aliases', () => {
  const raw =
    '\uFEFF---\r\nagent: Claude Code\r\n---\r\n\r\n# 審批\r\n\r\n[[日誌#今日|早報]]\n\n![[chart.png|500]]\n\n~~~md\n[[literal]]\n~~~'
  const doc = makeDoc(raw)
  assert.equal(sourceLabel(doc.review.sender!), 'Claude 閣老')
  assert.ok(doc.blocks.find((b) => b.type === 'paragraph')?.html?.includes('#folio-wiki='))
  assert.equal(doc.figures[0].src, 'chart.png')
  assert.equal(doc.blocks.at(-1)?.data, '[[literal]]')
  for (const b of doc.blocks)
    assert.equal(raw.slice(b.position.startOffset, b.position.endOffset), b.rawMarkdown)
})
test('selection anchors survive inserted blocks and distinguish a reviewed original from new prose', () => {
  const base = '# 原稿\n\n前文\n\n兩行重複\n兩行重複\n\n尾段'
  const raw = '新增一段\n\n' + base
  const origin = makeDoc(base),
    doc = makeDoc(raw, base)
  const b = doc.blocks.find((b) => b.rawMarkdown.includes('兩行'))!
  const second = noteAt(doc, b, '兩行重複', undefined, { occurrence: 1 })
  assert.deepEqual([second.line, second.endLine, second.reference], [6, 6, 'original'])
  assert.equal(noteAt(doc, doc.blocks[0]).reference, 'draft')
  const old = noteAt(origin, origin.blocks.at(-1)!)
  assert.equal(relocate(old, doc.blocks, origin.blocks).blockId, doc.blocks.at(-1)?.id)
  const missing = makeDoc(raw.replace('\n\n尾段', '').replace('新增一段\n\n', ''))
  assert.equal(relocate(old, missing.blocks, origin.blocks).blockId, '')
})
test('changed rows, line offsets and sensitive fields are separated in the report', async () => {
  const basis = '第一行\n\n第二行\n',
    raw = '前言\n\n第一行\n\n第二行修訂\n'
  const doc = makeDoc(raw, basis)
  doc.review.draft = { ...noteAt(doc, doc.blocks[0]), comment: '私人草稿' }
  doc.review.notes.push({ ...noteAt(doc, doc.blocks[1]), comment: '需核實' })
  doc.marks = [{ id: 'privateMark', color: 'gold', parts: [] }]
  const report = await reportFor(doc, 'returned')
  assert.deepEqual(
    changes(basis, raw).map((c) => [c.line, c.newLine]),
    [
      [1, 1],
      [3, 5],
    ],
  )
  assert.equal(report.comments[0].line, 1)
  assert.equal(report.comments[0].comment, '需核實')
  assert.doesNotMatch(JSON.stringify(report), /privateMark|私人草稿/)
  assert.notEqual(report.baseVersion, report.version)
})
