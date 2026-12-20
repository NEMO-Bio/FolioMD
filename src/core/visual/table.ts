import type { ExtractedTable } from '../../types/document'
export type Kind = 'bar' | 'line' | 'scatter'
type Column = {
  id: number
  name: string
  unit: string
  values: number[]
  labels: string[]
  numeric: boolean
  time: boolean
  distinct: number
  count: number
  identifier: boolean
}
export type Plan = { kind: Kind; x: number; y: number }
export type Dataset = { cols: Column[]; measures: Column[]; recommended: Plan; category?: Column }
export type Datum = { x: number; y: number; label: string; name: string; row: number }
const clean = (s: string) =>
  s
    .trim()
    .replace(/^(?:\*\*|__|`)(.+?)(?:\*\*|__|`)$/, '$1')
    .replace(/\\\|/g, '|')
    .trim()
const missing = /^(?:|[-—–]+|n\/?a|null|nan|缺失|暂无|无|暫無|無|…|\.{3})$/i
function parseNumber(text: string) {
  const s = text.replace(/[−－]/g, '-').replace(/％/g, '%').replace(/，/g, ',')
  const m = s.match(
    /^([$¥￥€£]?)\s*([+-]?(?:\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(%|‰|ms|s|min|h|kg|g|km|cm|mm|m|ml|L|k?Hz|[KMGT]?B|℃|°C|人|[万萬]?元|[亿億]元|[个個万萬亿億]|次|天|秒|分|小[时時]|件|[台臺]|倍)?$/,
  )
  if (!m || (m[1] && m[3])) return
  const value = Number(m[2].replaceAll(',', ''))
  if (!Number.isFinite(value) || Math.abs(value) > 1e100) return
  return { value, unit: m[1] || m[3] || '' }
}
// Unlike a chart, a table can have just one observation. Ignore missing values
// for alignment and leave them at the end when sorting in either direction.
export function numericColumn(t: Pick<ExtractedTable, 'rows'>, index: number) {
  const values: (number | null)[] = []
  let unit: string | undefined
  for (const row of t.rows) {
    const text = clean(row[index] || '')
    if (missing.test(text)) {
      values.push(null)
      continue
    }
    const parsed = parseNumber(text)
    if (!parsed || (unit !== undefined && parsed.unit !== unit)) return
    unit = parsed.unit
    values.push(parsed.value)
  }
  return unit === undefined ? undefined : values
}
function dateValue(s: string) {
  const clock = s.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/)
  if (clock) return +clock[1] * 3600 + +clock[2] * 60 + Number(clock[3] || 0)
  const weekday = s.match(/^(?:星期|周|週)([一二三四五六日天])$/)
  if (weekday) return '一二三四五六日'.indexOf(weekday[1].replace('天', '日')) + 1
  const q = s.match(/^(?:(\d{4})[-年 ]?)?(?:[Qq]([1-4])|第?([1-4])季度)$/)
  if (q) return Number(q[1] || 2000) * 4 + Number(q[2] || q[3])
  const md = s.match(/^(\d{1,2})月(\d{1,2})日$/)
  if (md) return dateValue('2000-' + md[1] + '-' + md[2])
  const month = s.match(/^(\d{1,2})月$/)
  if (month && +month[1] >= 1 && +month[1] <= 12) return +month[1]
  const m = s.match(/^(\d{4})(?:[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?)?月?|年)$/)
  if (!m) return
  const y = +m[1],
    mo = Number(m[2] || 1),
    d = Number(m[3] || 1)
  const ms = Date.UTC(y, mo - 1, d)
  const date = new Date(ms)
  if (date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d)
    return ms / 86400000
}
const idPattern =
  /^(id|编号|序号|学号|工号|代码|編號|序號|#|排名|名次|學號|工號|代碼|索引|index|rank|no\.?)$/i
const timePattern =
  /^(时间|天数|第几天|轮次|迭代次数|步数|日期|時間|週次|週|周次|周|天數|年|年份|年度|月份|月|季度|第幾天|輪次|迭代次數|步數|date|year|month|day|time|week|quarter|epoch|step)(?:$|[ (（])/i
function column(name: string, id: number, labels: string[]): Column {
  const present = labels.filter((s) => !missing.test(s))
  const cells = present.map(parseNumber)
  const units = new Set(cells.map((c) => c?.unit))
  const numeric = present.length >= 2 && cells.every(Boolean) && units.size === 1
  const dates = present.length >= 2 && present.every((s) => dateValue(s) !== undefined)
  const time =
    dates ||
    (numeric &&
      (timePattern.test(name) ||
        (id === 0 &&
          present.every((s) => /^(?:19|20)\d{2}$/.test(s)) &&
          new Set(present).size === present.length)))
  const unit = numeric ? cells[0]!.unit : ''
  const values = labels.map((s) =>
    dates ? (dateValue(s) ?? NaN) : numeric ? (parseNumber(s)?.value ?? NaN) : NaN,
  )
  return {
    id,
    name,
    unit,
    values,
    labels,
    numeric,
    time,
    distinct: new Set(present).size,
    count: present.length,
    identifier: idPattern.test(name),
  }
}
export function analyze(t: Pick<ExtractedTable, 'headers' | 'rows'>): Dataset | undefined {
  if (t.rows.length < 2) return
  const cols = t.headers.map((h, i) =>
    column(
      clean(h) || '第 ' + (i + 1) + ' 列',
      i,
      t.rows.map((r) => clean(r[i] || '')),
    ),
  )
  const measures = cols.filter((c) => c.numeric && !c.time && !c.identifier)
  if (!measures.length) return
  const useful = measures.filter((c) => c.distinct > 1)
  const ranked = [...(useful.length ? useful : measures)].sort((a, b) => b.count - a.count)
  const y = ranked[0].id
  const time = cols.find((c) => c.time && c.distinct > 1)
  const category = cols.find(
    (c) =>
      !c.numeric &&
      !c.time &&
      !c.identifier &&
      c.distinct > 1 &&
      c.labels.every((s) => missing.test(s) || !parseNumber(s)),
  )
  const ids = cols.find((c) => c.identifier && !c.time && c.distinct > 1)
  const ordered = useful.find((c) => /^(x|自变量|自變量)$/i.test(c.name))
  const label = category || ids
  const row = column(
    '行號',
    cols.length,
    t.rows.map((_, i) => String(i + 1)),
  )
  cols.push(row)
  let recommended: Plan
  const x = ordered || useful[0]
  const pair =
    useful.length >= 2 && (!category || ordered) ? ranked.find((c) => c !== x && overlap(x, c)) : undefined
  const timeline = time && ranked.find((c) => overlap(time, c))
  if (time && timeline) recommended = { kind: 'line', x: time.id, y: timeline.id }
  else if (pair) recommended = { kind: 'scatter', x: x.id, y: pair.id }
  else recommended = { kind: 'bar', x: label?.id ?? row.id, y }
  return { cols, measures, recommended, category: label }
}
function overlap(a: Column, b: Column) {
  let count = 0
  for (let i = 0; i < a.values.length; i++) {
    if (Number.isFinite(a.values[i]) && Number.isFinite(b.values[i]) && ++count === 2) return true
  }
  return false
}
export function choose(data: Dataset, kind: Kind, prior: Plan): Plan {
  const { cols, measures, recommended, category } = data
  const y = prior.y
  if (kind === recommended.kind && y === recommended.y) return recommended
  if (kind === 'scatter') {
    const other = measures.filter((c) => c.id !== y)
    const x =
      other.find((c) => c.distinct > 1 && overlap(c, cols[y])) ||
      other.find((c) => overlap(c, cols[y])) ||
      other[0]
    return x ? { kind, x: x.id, y } : prior
  }
  const x = kind === 'line' ? cols.find((c) => c.time) || category : category || cols.find((c) => c.time)
  return { kind, x: (x || cols.at(-1)!).id, y }
}
export const axisName = (c: Column) =>
  c.unit && !c.name.includes(c.unit) ? c.name + ' (' + c.unit + ')' : c.name
export function series(data: Dataset, plan: Plan) {
  const x = data.cols[plan.x],
    y = data.cols[plan.y]
  const scale = plan.kind === 'scatter' || (plan.kind === 'line' && (x.time || x.numeric))
  const points: Datum[] = []
  let skipped = 0
  for (let i = 0; i < x.labels.length; i++) {
    const label = x.labels[i],
      value = y.values[i]
    if (missing.test(label)) {
      skipped++
      continue
    }
    if (!Number.isFinite(value)) {
      skipped++
      if (plan.kind !== 'line') continue
    }
    points.push({
      x: scale ? x.values[i] : points.length,
      y: value,
      label,
      name: data.category?.labels[i] || '',
      row: i + 1,
    })
  }
  if (scale) points.sort((a, b) => a.x - b.x)
  return { points, skipped }
}
