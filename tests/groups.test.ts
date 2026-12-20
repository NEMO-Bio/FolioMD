import { test } from 'node:test'
import assert from 'node:assert/strict'
import { batchNames, makeGroup, move, detach, ungroup } from '../src/store/groups.ts'
import type { TabDocument } from '../src/types/document.ts'
test('separate loose files and root directories, keep nested folders in their root group', () => {
  assert.deepEqual(batchNames(['A.md', 'B.md']), [undefined, undefined])
  assert.deepEqual(batchNames(['Docs/a.md', 'Docs/figures/b.md', 'Lab/a.md', 'c.md', 'd.md', 'e.md']), [
    'Docs',
    'Docs',
    'Lab',
    '',
    '',
    '',
  ])
})
test('moving tabs and whole groups preserves contiguous membership and document history', () => {
  const g = makeGroup({}, '實驗'),
    h = makeGroup({ [g.id]: g }, '項目')
  const tabs = Array.from(
    { length: 7 },
    (_, i) =>
      ({
        id: String(i),
        history: ['old' + i],
        rawContent: 'raw' + i,
        groupId: i < 3 ? g.id : i < 5 ? h.id : undefined,
      }) as TabDocument,
  )
  const state = { tabs, groups: { [g.id]: g, [h.id]: h } }
  const ids = [...tabs.map((t) => t.id), g.id, h.id]
  for (const from of ids)
    for (const id of [...ids, 'end'])
      for (const zone of ['before', 'join', 'after'] as const) {
        const result = move(state, from, { id, zone })
        assert.deepEqual(
          result.tabs.map((t) => t.id).sort(),
          tabs.map((t) => t.id),
        )
        for (const t of result.tabs) {
          assert.equal(t.history, tabs[Number(t.id)].history)
          assert.equal(t.rawContent, tabs[Number(t.id)].rawContent)
          if (t.groupId) assert.ok(result.groups[t.groupId])
        }
        for (const key of Object.keys(result.groups)) {
          const members = result.tabs
            .map((t) => t.groupId)
            .map((g, i) => (g === key ? i : -1))
            .filter((i) => i !== -1)
          assert.ok(members.length > 0)
          assert.equal(members.at(-1)! - members[0] + 1, members.length)
        }
      }
  assert.deepEqual(
    detach(state, '1')
      .tabs.slice(0, 3)
      .map((t) => t.id),
    ['0', '2', '1'],
  )
  assert.equal(ungroup(state, g.id).groups[g.id], undefined)
})
