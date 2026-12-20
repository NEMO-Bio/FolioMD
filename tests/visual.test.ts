import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formula, sample, distance, shortest } from '../src/core/visual/formula.ts'
import { analyze, choose, series, axisName, numericColumn } from '../src/core/visual/table.ts'
function curve(tex: string) {
  const entry = formula(tex)
  assert.ok(entry?.kind === 'curve', tex)
  return entry
}
test('evaluate LaTeX expressions with parameter sliders and standard arithmetic precedence', () => {
  const wave = curve('f(x) = a \\sin(bx)+c')
  assert.deepEqual(wave.params, ['a', 'b', 'c'])
  assert.equal(wave.value({ a: 2, x: Math.PI / 4, b: 2, c: 3 }), 5)
  assert.equal(curve('y=\\sin 2x').value({ x: Math.PI / 4 }), 1)
  assert.equal(curve('y=\\frac{x^2+1}{\\sqrt{9}}').value({ x: 2 }), 5 / 3)
  assert.equal(curve('y=-x^2 + 2x + 1').value({ x: 3 }), -2)
  assert.ok(Math.abs(curve('g(t)=e^{-t^2}').value({ t: -2 }) - Math.exp(-4)) < 1e-14)
  assert.equal(curve('y=\\cos^2(x)').value({ x: 0 }), 1)
  assert.deepEqual(curve('y=\\alpha\\sin(\\omega x)').params, ['α', 'ω'])
  assert.equal(curve('y=\\sin^2(x)+\\cos^2(x)').value({ x: 0 }), 1)
})
test('do not invent points in undefined domains, execute scripts or graph unknown notation', () => {
  const a = sample(curve('y=1/x'), {}, -1, 1, 4)
  assert.ok(Number.isNaN(a[2].y))
  assert.ok(Number.isNaN(sample(curve('y=\\sqrt{x}'), {}, -1, 1, 4)[0].y))
  for (const t of [
    'x',
    'x^2+y^2=1',
    'y=\\sum_{i=1}^x i',
    'y=\\unknown{x}',
    '\\frac{1}{',
    'y=window.alert(x)',
    'x;close()',
    'x+x'.repeat(800),
  ])
    assert.equal(formula(t), undefined, t)
})
test('shortest path is measured on the weighted example graph', () => {
  const result = shortest(0, 6)
  assert.deepEqual(result.path, [0, 2, 5, 6])
  assert.equal(result.total, distance(0, 2) + distance(2, 5) + distance(5, 6))
  assert.deepEqual(shortest(6, 0).path, [6, 5, 2, 0])
})
test('skip constant or identifier defaults, preserve percentage points, missing values and negative decimals', () => {
  const t = analyze({
    headers: ['方法', 'ID', '樣本數', '得分', '耗時'],
    rows: [
      ['A', '1', '100', '**85%**', '−1.5 ms'],
      ['B', '2', '100', '—', '3.2 ms'],
      ['C', '3', '100', '98.1%', 'N/A'],
      ['D', '4', '100', '90%', '2.7 ms'],
    ],
  })!
  assert.deepEqual(t.recommended, { kind: 'bar', x: 0, y: 3 })
  assert.equal(axisName(t.cols[3]), '得分 (%)')
  const bar = series(t, t.recommended)
  assert.equal(bar.skipped, 1)
  assert.deepEqual(
    bar.points.map((p) => p.y),
    [85, 98.1, 90],
  )
  assert.equal(t.cols[4].values[0], -1.5)
  const line = series(t, choose(t, 'line', t.recommended))
  assert.ok(Number.isNaN(line.points[1].y))
  assert.equal(choose(t, 'scatter', t.recommended).x, 4)
})
test('sort dates chronologically without mutating the source and plot numeric pairs', () => {
  const rows = [
    ['2026-04', '1,018'],
    ['2026-03', '1,000'],
    ['2026-05', '955'],
  ]
  const t = analyze({ headers: ['月', '訪客'], rows })!
  assert.equal(t.recommended.kind, 'line')
  assert.deepEqual(
    series(t, t.recommended).points.map((p) => p.y),
    [1000, 1018, 955],
  )
  assert.equal(rows[0][0], '2026-04')
  const xy = analyze({
    headers: ['x', 'y'],
    rows: [
      ['2', '5e-3'],
      ['1', '-.2'],
    ],
  })!
  assert.equal(xy.recommended.kind, 'scatter')
  assert.deepEqual(
    series(xy, xy.recommended).points.map((p) => [p.x, p.y]),
    [
      [1, -0.2],
      [2, 0.005],
    ],
  )
})
test('reject mixed units, invalid thousands, text-only columns and empty series', () => {
  for (const col of [
    ['1 kg', '500 g'],
    ['2%', '0.2'],
    ['1,2', '10'],
    ['a', 'b'],
    ['', '—'],
  ]) {
    assert.equal(
      analyze({
        headers: ['label', 'foo'],
        rows: [
          ['A', col[0]],
          ['B', col[1]],
        ],
      }),
      undefined,
    )
  }
})

test('choose a pair with shared observations and recognize times of day', () => {
  const t = analyze({
    headers: ['x', 'a', 'b'],
    rows: [
      ['1', '', '7'],
      ['2', '—', '8'],
      ['', '3', ''],
      ['', '4', ''],
    ],
  })!
  assert.deepEqual(t.recommended, { kind: 'scatter', x: 0, y: 2 })
  const hours = analyze({
    headers: ['時刻', '流量'],
    rows: [
      ['13:35', '37'],
      ['8:20', '25'],
    ],
  })!
  assert.equal(hours.recommended.kind, 'line')
  assert.deepEqual(
    series(hours, hours.recommended).points.map((p) => p.y),
    [25, 37],
  )
})

test('numeric typesetting tolerates missing entries, units and formatted cells without changing source', () => {
  const rows = [
    ['**2,345**', 'N/A', '￥5.1', '0.2kg'],
    ['—', '…', '', '5m'],
    ['−1.5E3', '無', '￥3.4', ''],
  ]
  assert.deepEqual(numericColumn({ rows }, 0), [2345, null, -1500])
  assert.equal(numericColumn({ rows }, 1), undefined)
  assert.deepEqual(numericColumn({ rows }, 2), [5.1, null, 3.4])
  assert.equal(numericColumn({ rows }, 3), undefined)
  assert.deepEqual(numericColumn({ rows: [['23％']] }, 0), [23])
  assert.equal(rows[0][0], '**2,345**')
})
