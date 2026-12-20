// Reproducible synthetic illustration, drawn with the same points in both projections.
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'
// Render two palettes from identical coordinates. Only the built-in sample uses these.
for (const dark of [false, true]) {
  let seed = 1207
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const colors = dark
    ? [
        '#739ec2',
        '#57aaba',
        '#61b7a7',
        '#8bc6aa',
        '#bacba4',
        '#d6cf9d',
        '#e3bd7e',
        '#e8a36c',
        '#e98559',
        '#e76a51',
        '#c95349',
      ]
    : [
        '#233e51',
        '#285964',
        '#38756e',
        '#509084',
        '#85ad99',
        '#b0b68a',
        '#c6a464',
        '#cc804b',
        '#be573a',
        '#aa392b',
        '#782e29',
      ]
  function spectrum(t) {
    const p = t * (colors.length - 1),
      i = Math.min(Math.floor(p), colors.length - 2)
    const rgb = (c) => [1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16))
    const a = rgb(colors[i]),
      b = rgb(colors[i + 1])
    return 'rgb(' + a.map((v, j) => Math.round(v + (b[j] - v) * (p - i))).join(',') + ')'
  }
  let svg = ''
  function line([x, y], [a, b], stroke = '#ded9cb', w = 0.85) {
    svg +=
      '<path d="M' +
      x +
      ' ' +
      y +
      'L' +
      a +
      ' ' +
      b +
      '" fill="none" stroke="' +
      stroke +
      '" stroke-width="' +
      w +
      '"/>'
  }
  function label(x, y, s, size = 11, color = '#625e54', weight = 400, anchor = 'middle') {
    svg +=
      '<text x="' +
      x +
      '" y="' +
      y +
      '" text-anchor="' +
      anchor +
      '" fill="' +
      color +
      '" font-size="' +
      size +
      '" font-weight="' +
      weight +
      '">' +
      s +
      '</text>'
  }
  function point(x, y, r, c, opacity = 1) {
    svg +=
      '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" opacity="' + opacity + '"/>'
  }
  function save(name, w, h) {
    const doc =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#faf8f2"/>' +
      svg +
      '</svg>'
    const palette = {
      '#faf8f2': '#201f1d',
      '#ded9cb': '#383733',
      '#a9a291': '#655f54',
      '#625e54': '#b6b1a6',
      '#37342e': '#d6d0c4',
      '#787268': '#8f8a80',
      '#514e45': '#b6b1a6',
      '#b5c9bf': '#375853',
    }
    const out = new Resvg(dark ? doc.replace(/#[a-f0-9]{6}/g, (color) => palette[color] || color) : doc, {
      fitTo: { mode: 'zoom', value: 3 },
    })
    writeFileSync('public/examples/figures/' + name + (dark ? '-dark' : '') + '.png', out.render().asPng())
    svg = ''
  }
  const P = (x, y, z) => [204 + x * 118 + y * 42, 155 - z * 96 - y * 26 + x * 14]
  for (let i = -1; i < 1.01; i += 0.4) {
    line(P(i, -1, -1), P(i, 1, -1))
    line(P(i, 1, -1), P(i, 1, 1))
    line(P(-1, i, -1), P(1, i, -1))
    line(P(-1, i, 1), P(-1, i, -1))
    line(P(-1, -1, i), P(-1, 1, i))
    line(P(-1, 1, i), P(1, 1, i))
  }
  for (const [x, y, z] of [
    [1, -1, -1],
    [-1, -1, 1],
    [1, 1, -1],
  ]) {
    line(P(-1, -1, -1), P(x === 1 ? 1 : -1, -1, z === 1 ? 1 : -1), '#a9a291', 1)
  }
  line(P(1, -1, -1), P(1, 1, -1), '#a9a291', 1)
  label(143, 298, 'x', 15, '#37342e')
  label(319, 276, 'y', 15, '#37342e')
  label(22, 152, 'z', 15, '#37342e')
  const data = []
  for (let i = 0; i < 5350; i++) {
    const t = random(),
      y = random() * 2 - 1,
      a = t * Math.PI * 3.23 - 1.34,
      r = 0.145 + 0.85 * t
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    data.push({ x, y, z, t })
  }
  data
    .sort((a, b) => b.y - a.y)
    .forEach(({ x, y, z, t }) => {
      const [u, v] = P(x * 1.05, y, z * 1.06)
      point(u, v, 1.81, spectrum(t), 0.95)
    })
  const x0 = 505,
    y0 = 43,
    w = 295,
    h = 214
  for (let i = 0; i <= 6; i++) line([x0 + (i * w) / 6, y0], [x0 + (i * w) / 6, y0 + h], '#ded9cb')
  for (let i = 0; i <= 5; i++) line([x0, y0 + (i * h) / 5], [x0 + w, y0 + (i * h) / 5], '#ded9cb')
  line([x0, y0], [x0, y0 + h], '#a9a291')
  line([x0, y0 + h], [x0 + w, y0 + h], '#a9a291')
  label(652, 282, 'Dimension 1', 13, '#625e54')
  svg += '<g transform="translate(486 150) rotate(-90)">'
  label(0, 0, 'Dimension 2', 13, '#625e54')
  svg += '</g>'
  data.forEach(({ t, y }) => {
    const u = t * (0.5 + 0.5 * t)
    point(
      x0 + 14 + (w - 28) * u + 4 * y + Math.sin(6 * t + y) * 4,
      y0 + 105 + ((h - 43) * y) / 2 + 6 * Math.sin(t * 5) + 7 * t + 1.2 * (random() - 0.5),
      1.72,
      spectrum(t),
      0.91,
    )
  })
  line([377, 157], [445, 157], '#787268', 1.55)
  line([445, 157], [437, 151], '#787268', 1.55)
  line([445, 157], [437, 163], '#787268', 1.55)
  label(411, 144, 'Isomap', 14, '#514e45', 500)
  save('swiss-roll', 840, 315)
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y)
  const subset = data.filter((_, i) => i % 36 === 0)
  for (let i = 0; i < 2; i++) {
    const pr = (a) => [205 + 400 * i + a.x * 135 + a.y * 51, 145 - a.z * 126 - a.y * 28]
    for (const p of subset) {
      const ns = [...subset].sort((a, b) => dist(a, p) - dist(b, p))
      for (const n of ns.slice(1, i ? 14 : 5)) line(pr(p), pr(n), '#b5c9bf', 0.9)
    }
    for (const p of subset) point(...pr(p), 3.5, spectrum(p.t))
    label(205 + 400 * i, 277, 'k = ' + (i ? 13 : 4), 16)
  }
  save('neighbors', 810, 300)
}
