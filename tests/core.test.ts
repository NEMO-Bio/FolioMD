import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument } from '../src/core/parser/parseDocument.ts'
import { applyBlockPatch, decode, editSource, toLF } from '../src/core/patch/applyBlockPatch.ts'
import { asDelimited, serializeTable } from '../src/core/patch/serializeTable.ts'
const prefix = '\ufeff---\r\na: b\r\n---\r\n\r\n<!-- meta -->\n\n# 測試β🌲\r\n\r\n表 1：原文\r\n\r\n'
const table = '| 方法 | F1 |\r\n| :--- | ---: |\r\n| **A** | 0.8 |\r\n| B\\|C | 0.9 |'
const suffix = '\r\n\r\n\n中文Mixed2文字 $x^2$  \r\nEnd'
test('source offsets, UTF-8 BOM, mixed endings, aligned table and byte preservation', () => {
  const raw = decode(Buffer.from(prefix + table + suffix))
  const d = parseDocument(raw)
  const b = d.blocks.find((b) => b.type === 'table')!
  assert.equal(b.rawMarkdown, table)
  assert.equal(b.position.startOffset, prefix.length)
  assert.equal(b.position.startLine, 11)
  assert.equal(d.blocks[0].type, 'frontmatter')
  assert.deepEqual(d.tables[0].rows, [
    ['**A**', '0.8'],
    ['B\\|C', '0.9'],
  ])
  assert.equal(d.tables[0].title, '表 1：原文')
  const t = d.tables[0]
  t.rows[1][1] = '0.95'
  const changed = applyBlockPatch(raw, b.position, serializeTable(t))
  assert.ok(changed.startsWith(prefix) && changed.endsWith(suffix))
  assert.deepEqual(parseDocument(changed).tables[0].rows, t.rows)
  assert.match(d.blocks.at(-1)!.html!, /cjk-gap/)
  assert.match(d.blocks.at(-1)!.html!, /katex/)
  assert.equal(asDelimited(t, '\t'), '方法\tF1\r\n**A**\t0.8\r\nB|C\t0.95')
  const from = toLF(raw).indexOf('🌲')
  assert.equal(editSource(raw, [{ from, to: from + 2, insert: 'B' }]), raw.replace('🌲', 'B'))
})
test('figure caption priorities and merged slice', () => {
  const img = '![a](a.png "title")\n\n*The caption*'
  const raw =
    img +
    '\n\n![b](b.png)\nFig. 2: caption\n\n![c](c.png "title")\n\n![z.png](z.png)\n\n<figure><img src="foo"><figcaption>Test</figcaption></figure>\n\n```mermaid\ngraph TD\nA-->B\n```'
  const d = parseDocument(raw)
  assert.deepEqual(
    d.figures.map((f) => f.caption),
    ['The caption', 'Fig. 2: caption', 'title', '', 'Test', ''],
  )
  assert.equal(d.blocks[0].rawMarkdown, img)
  assert.equal(d.figures.at(-1)?.diagram, 'graph TD\nA-->B')
})
test('no raw script handlers, malicious links, or spacing in code', () => {
  const d = parseDocument('[test](javascript:alert%281%29) <img src="foo" onerror="alert(1)"> `中A`')
  assert.doesNotMatch(d.blocks[0].html!, /javascript:|onerror|cjk-gap/)
})
test('large fixture and precise positions on every block', () => {
  const raw =
    '## 示例 Test 理論\n\n正文Text123\n\n| key | value |\n| --- | --- |\n| A | 42 |\n\n```sh\necho 42\n```\n\n'.repeat(
      160,
    )
  const d = parseDocument(raw)
  assert.ok(raw.length > 10000)
  assert.equal(d.blocks.length, 640)
  assert.equal(d.tables.length, 160)
  for (const b of d.blocks) {
    const p = b.position
    assert.equal(raw.slice(p.startOffset, p.endOffset), b.rawMarkdown)
    assert.equal(raw.slice(0, p.startOffset).split('\n').length, p.startLine)
    assert.equal(raw.slice(0, p.endOffset).split('\n').length, p.endLine)
  }
})
test('source multi-edit maps CRLF and astral characters without rewriting adjacent bytes', () => {
  const raw = '\r\na🌲b\rc\n\r\nxyz\n'
  assert.equal(
    editSource(raw, [
      { from: 1, to: 2, insert: 'new\n' },
      { from: 9, to: 12, insert: 'ok' },
    ]),
    '\r\nnew\r\n🌲b\rc\n\r\nok\n',
  )
  const b = parseDocument('  中文\r\n').blocks[0]
  assert.equal(applyBlockPatch('  中文\r\n', b.position, '新文\n'), '  新文\r\n')
})
test('CSV quotes, empty cells and escaped table delimiters survive reparse', () => {
  const t = parseDocument('| A | B | C |\n|---|---|---|\n|a||b|').tables[0]
  t.rows.push(['a,"b"', '', 'x|y'])
  const parsed = parseDocument(serializeTable(t)).tables[0]
  assert.equal(asDelimited(parsed, ','), 'A,B,C\r\na,,b\r\n"a,""b""",,x|y')
})
