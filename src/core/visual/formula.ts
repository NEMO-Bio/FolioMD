// A bounded expression grammar. A document can supply numbers, operators and
// identifiers, never JavaScript or properties on runtime objects.
type Values = Record<string, number>
type Term = (values: Values) => number
export type Curve = { kind: 'curve'; tex: string; variable: string; params: string[]; value: Term }
export type Formula = Curve | { kind: 'path'; tex: string }

const unary = new Map<string, (n: number) => number>([
  ['sin', Math.sin],
  ['cos', Math.cos],
  ['tan', Math.tan],
  ['arcsin', Math.asin],
  ['arccos', Math.acos],
  ['arctan', Math.atan],
  ['exp', Math.exp],
  ['ln', Math.log],
  ['log', Math.log10],
  ['sqrt', Math.sqrt],
  ['abs', Math.abs],
  ['sinh', Math.sinh],
  ['cosh', Math.cosh],
  ['tanh', Math.tanh],
])
const variables = new Map([
  ['alpha', 'α'],
  ['beta', 'β'],
  ['theta', 'θ'],
  ['mu', 'μ'],
  ['sigma', 'σ'],
  ['omega', 'ω'],
  ['lambda', 'λ'],
  ['phi', 'φ'],
  ['pi', 'π'],
])
const bad = (): never => {
  throw Error('unsupported expression')
}
const name = /^[a-zA-Zαβθμσωλφ]$/
const number = /^(?:\d+\.?\d*|\.\d+)$/
const pathTex = String.raw`d_G(i,j) = \min_{p:i\leadsto j} \sum_{(u,v)\in p} \lVert x_u-x_v \rVert_2`
const compact = (s: string) => s.replace(/\s/g, '')
function tokens(input: string) {
  const src = input
    .replace(/\\(?:left|right)\b|\\[,!;: ]|\\(?:quad|qquad)\b/g, '')
    .replace(/[−–]/g, '-')
    .replace(/\\(?:cdot|times)\b|[·×]/g, '*')
    .replace(/\\div\b|÷/g, '/')
    .replace(/\\(?:tfrac|dfrac)\b/g, '\\frac')
  const parts =
    src.match(
      /\\[a-zA-Z]+|\d+\.?\d*|\.\d+|arcsin|arccos|arctan|sqrt|sinh|cosh|tanh|sin|cos|tan|exp|abs|ln|log|pi|[^\s]/g,
    ) || []
  if (parts.length > 160) bad()
  return parts.map((s) => {
    const word = s.replace(/^\\/, '')
    if (variables.has(word)) return variables.get(word)!
    if (s.startsWith('\\') && !unary.has(word) && word !== 'frac') bad()
    return word
  })
}
export function formula(tex: string): Formula | undefined {
  if (!tex || tex.length > 500) return
  if (compact(tex) === compact(pathTex)) return { kind: 'path', tex }
  try {
    const a = tokens(tex)
    if (a.includes('') || a.some((word, i) => word === '^' && a[i + 1] === '^')) return
    const eq = a.indexOf('=')
    let variable = ''
    if (eq !== -1) {
      const lhs = a.splice(0, eq + 1).slice(0, -1)
      if (lhs.length === 4 && name.test(lhs[0]) && lhs[1] === '(' && name.test(lhs[2]) && lhs[3] === ')')
        variable = lhs[2]
      else if (lhs.join('') !== 'y') return
    }
    const symbols = new Set<string>()
    let pos = 0
    const peek = () => a[pos] || ''
    function take(s: string) {
      if (peek() !== s) return false
      pos++
      return true
    }
    function group(): Term {
      const end = take('(') ? ')' : take('{') ? '}' : bad()
      const fn = sum()
      if (!take(end)) bad()
      return fn
    }
    function atom(): Term {
      if (['{', '('].includes(peek())) return group()
      const head = a[pos++] || ''
      if (head === 'frac') {
        const n = group(),
          d = group()
        return (v) => n(v) / d(v)
      }
      if (number.test(head)) {
        const c = Number(head)
        if (!Number.isFinite(c)) bad()
        return () => c
      }
      if (head === 'π') return () => Math.PI
      if (head === 'e') return () => Math.E
      const op = unary.get(head)
      if (op) {
        if (head === 'sqrt') {
          const root = group()
          return (v) => Math.sqrt(root(v))
        }
        const exponent = take('^') ? atom() : undefined
        const grouped = ['{', '('].includes(peek())
        let arg = grouped ? group() : signed()
        // The unparenthesized argument in sin 2x is a single product.
        while (!grouped && (name.test(peek()) || peek() === 'π')) {
          const left = arg,
            right = signed()
          arg = (v) => left(v) * right(v)
        }
        return exponent ? (v) => op(arg(v)) ** exponent(v) : (v) => op(arg(v))
      }
      if (!name.test(head)) return bad()
      symbols.add(head)
      return (v) => v[head]
    }
    function signed(): Term {
      if (take('-')) {
        const inner = signed()
        return (v) => -inner(v)
      }
      if (take('+')) return signed()
      const base = atom()
      if (!take('^')) return base
      const pow = signed()
      return (v) => base(v) ** pow(v)
    }
    function product(): Term {
      let f = signed()
      while (peek() && !['+', '-', ')', '}'].includes(peek())) {
        const div = take('/')
        if (!div && !take('*') && number.test(peek())) bad()
        const left = f,
          right = signed()
        f = div ? (v) => left(v) / right(v) : (v) => left(v) * right(v)
      }
      return f
    }
    function sum(): Term {
      let f = product()
      while (peek() === '+' || peek() === '-') {
        const minus = a[pos++] === '-'
        const left = f,
          right = product()
        f = minus ? (v) => left(v) - right(v) : (v) => left(v) + right(v)
      }
      return f
    }
    const value = sum()
    variable ||= ['x', 't', 'θ'].find((k) => symbols.has(k)) || ''
    if (
      pos !== a.length ||
      !variable ||
      !symbols.has(variable) ||
      symbols.has('y') ||
      (a.length === 1 && eq === -1)
    )
      return
    const params = [...symbols].filter((k) => k !== variable)
    if (params.length > 5) return
    return { kind: 'curve', tex, variable, params, value }
  } catch {
    return
  }
}

export type XY = { x: number; y: number }
export function sample(curve: Curve, params: Values, lo: number, hi: number, count = 800) {
  const v = { ...params }
  const points: XY[] = []
  for (let i = 0; i <= count; i++) {
    const x = lo + ((hi - lo) * i) / count
    v[curve.variable] = x
    const y = curve.value(v)
    points.push({ x, y: Number.isFinite(y) && Math.abs(y) < 1e100 ? y : NaN })
  }
  return points
}

// Shortest paths in the illustrative, undirected Euclidean neighborhood graph.
export const nodes = [
  [86, 199],
  [206, 71],
  [249, 258],
  [358, 146],
  [489, 60],
  [509, 283],
  [662, 158],
]
export const edges = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 3],
  [2, 5],
  [3, 4],
  [3, 5],
  [4, 6],
  [5, 6],
]
export const distance = (i: number, j: number) =>
  Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) / 100
export function shortest(start: number, end: number) {
  const todo = new Set(nodes.map((_, i) => i))
  const costs = nodes.map(() => Infinity),
    prev = nodes.map(() => -1)
  costs[start] = 0
  while (todo.size) {
    const u = [...todo].reduce((a, b) => (costs[a] < costs[b] ? a : b))
    todo.delete(u)
    if (u === end) break
    for (const [i, j] of edges) {
      if (u !== i && u !== j) continue
      const v = i === u ? j : i,
        d = costs[u] + distance(u, v)
      if (d < costs[v]) {
        costs[v] = d
        prev[v] = u
      }
    }
  }
  const path = []
  for (let k = end; k !== -1; k = prev[k]) path.unshift(k)
  return { path, total: costs[end] }
}
