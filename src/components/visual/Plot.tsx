import type { Paper } from '../../core/papers'
import { useId, useRef, useLayoutEffect, useState } from 'react'
import type { Datum, Kind } from '../../core/visual/table'
import type { XY } from '../../core/visual/formula'

export const fmt = (n: number, p = 5) =>
  !Number.isFinite(n)
    ? '—'
    : Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 0.0001)
      ? n.toExponential(2)
      : String(Number(n.toPrecision(p)))
function limits(min: number, max: number, count: number, zero = false) {
  if (zero) {
    min = Math.min(0, min)
    max = Math.max(0, max)
  }
  if (min === max) {
    const d = Math.abs(min) * 0.12 || 1
    min -= d
    max += d
  }
  const raw = (max - min) / count,
    base = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((s) => s * base >= raw) || 10) * base
  const lo = Math.floor(min / step),
    hi = Math.ceil(max / step)
  const ticks = Array.from({ length: Math.min(20, Math.max(0, hi - lo + 1)) }, (_, i) => (lo + i) * step)
  return { min: lo * step, max: hi * step, ticks }
}
function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, resize] = useState(800)
  useLayoutEffect(() => {
    const el = ref.current!
    const refresh = () => resize(Math.max(260, Math.floor(el.clientWidth)))
    refresh()
    const observer = new ResizeObserver(refresh)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}
const short = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…')
function spaced(rows: XY[], max: number) {
  if (rows.length <= max) return rows
  return Array.from({ length: max }, (_, i) => rows[Math.round((i * (rows.length - 1)) / (max - 1))])
}
type Props = {
  reference?: XY[]
  points: XY[] | Datum[]
  kind: Kind | 'curve'
  xTitle: string
  yTitle: string
  theme: Paper
}
export function palette(theme: Paper) {
  const { ink, primary, bar, panel, border, mute, rubric } = theme.colors
  const paper = theme.dark ? panel : bar
  // Resolve colours before serializing the standalone SVG for PNG export.
  const mix = (hex: string, amount: number) =>
    '#' +
    [1, 3, 5]
      .map((i) => {
        const channel = (value: string) => parseInt(value.slice(i, i + 2), 16)
        return Math.round(channel(hex) * amount + channel(paper) * (1 - amount))
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  return {
    paper,
    ink,
    mute,
    grid: mix(border, 0.75),
    axis: mix(mute, 0.69),
    main: primary,
    end: mix(primary, 0.64),
    hot: rubric,
  }
}
export function Plot({ points, reference, kind, xTitle, yTitle, theme }: Props) {
  const { ref, size: w } = useSize()
  const [mouse, hover] = useState<XY>()
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const c = palette(theme),
    bar = kind === 'bar',
    curve = kind === 'curve',
    scatter = kind === 'scatter'
  const h = w < 540 ? 308 : 365
  const usable = points.filter((p) => Number.isFinite(p.y))
  if (!usable.length)
    return (
      <div className="plotEmpty" ref={ref}>
        當前範圍內沒有可繪製的數值
      </div>
    )
  const ys = usable
    .map((p) => p.y)
    .concat(reference?.map((p) => p.y).filter(Number.isFinite) ?? [])
    .sort((a, b) => a - b)
  let ymin = ys[0],
    ymax = ys.at(-1)!
  // Stop a pole from flattening the rest of the curve.
  if (curve && ys.length > 50) {
    const mid = ys[Math.floor(ys.length / 2)],
      spread = ys[Math.floor(ys.length * 0.9)] - ys[Math.floor(ys.length * 0.1)]
    if (spread > 0) {
      if (ymax > mid + 12 * spread) ymax = mid + 2 * spread
      if (ymin < mid - 12 * spread) ymin = mid - 2 * spread
    }
  }
  const ya = limits(ymin, ymax, 5, bar)
  const below = bar && ya.min < 0
  const xmin = points[0].x,
    xmax = points.at(-1)!.x
  const n = w < 500 ? 4 : 8
  const xa = limits(xmin, xmax, n)
  const left = Math.max(48, ...ya.ticks.map((v) => fmt(v).length * 7 + 19)),
    right = w - 24,
    top = 36,
    bottom = h - (below ? 67 : 52)
  const width = right - left,
    height = bottom - top
  const low = bar ? -0.5 : scatter || xmin === xmax ? xa.min : xmin
  const high = bar ? points.length - 0.5 : scatter || xmin === xmax ? xa.max : xmax
  const x = (v: number) => left + ((v - low) / (high - low)) * width
  const y = (v: number) => bottom - ((v - ya.min) / (ya.max - ya.min)) * height
  const baseline = y(Math.max(ya.min, Math.min(0, ya.max)))
  const candidates =
    curve || scatter
      ? xa.ticks.filter((v) => v >= low && v <= high).map((v) => ({ x: v, label: fmt(v) }))
      : (spaced(
          points,
          Math.max(
            2,
            Math.floor(
              width /
                Math.max(
                  34,
                  Math.min(
                    126,
                    (points as Datum[]).reduce((len, p) => Math.max(len, p.label.length), 0) * 9 + 10,
                  ),
                ),
            ),
          ),
        ) as Datum[])
  const maxChars = Math.max(3, Math.min(18, Math.floor(width / candidates.length / 10)))
  const labels: { x: number; label: string; anchor: 'start' | 'middle' | 'end' }[] = []
  let lastEdge = -Infinity
  for (const item of candidates) {
    const text = short(item.label, maxChars)
    const extent = Array.from(text).reduce((total, ch) => total + (ch.charCodeAt(0) > 255 ? 11.6 : 6.6), 0)
    const anchor = x(item.x) - extent / 2 < 4 ? 'start' : x(item.x) + extent / 2 > w - 4 ? 'end' : 'middle'
    const from = x(item.x) - (anchor === 'start' ? 0 : anchor === 'middle' ? extent / 2 : extent)
    if (from < lastEdge + 5) continue
    labels.push({ ...item, label: text, anchor })
    lastEdge = from + extent
  }
  const barsize = Math.min(78, (width / points.length) * 0.61)
  const nearest = mouse
    ? usable.reduce((a, b) => {
        const d = (p: XY) => (x(p.x) - mouse.x) ** 2 + (scatter ? (y(p.y) - mouse.y) ** 2 : 0)
        return d(a) < d(b) ? a : b
      })
    : undefined
  const detail = nearest as Datum | undefined
  function lines(rows: XY[]) {
    const segments: string[] = []
    if (!bar && !scatter) {
      let prev: XY | undefined
      for (const p of rows) {
        if (!Number.isFinite(p.y)) {
          prev = undefined
          continue
        }
        const jump = prev && curve && Math.abs(y(p.y) - y(prev.y)) > height * 1.5
        const xy = x(p.x).toFixed(2) + ' ' + Math.min(10000, Math.max(-10000, y(p.y))).toFixed(2)
        if (!prev || jump) segments.push('M' + xy)
        else segments[segments.length - 1] += ' L' + xy
        prev = p
      }
    }
    return segments
  }
  const segments = lines(points)
  const visible =
    nearest &&
    mouse &&
    y(nearest.y) >= top &&
    y(nearest.y) <= bottom &&
    (!curve || Math.abs(x(nearest.x) - mouse.x) < 3)
  return (
    <div className="plotFrame" ref={ref}>
      <svg
        className="chartGraphic"
        viewBox={'0 0 ' + w + ' ' + h}
        role="img"
        aria-label={yTitle + ' / ' + xTitle}
        fontFamily="Inter, PingFang SC, Microsoft YaHei, sans-serif"
        fontSize="11.5"
        fill={c.mute}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          hover({ x: ((e.clientX - b.x) * w) / b.width, y: ((e.clientY - b.y) * h) / b.height })
        }}
        onPointerLeave={() => hover(undefined)}
      >
        <defs>
          <linearGradient id={'fill' + uid} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor={c.main} stopOpacity={bar ? 1 : 0.2} />
            <stop offset="1" stopColor={c.end} stopOpacity={bar ? 0.9 : 0.02} />
          </linearGradient>
          <clipPath id={'clip' + uid}>
            <rect x={left - 4} width={width + 8} y={top - 5} height={height + 10} />
          </clipPath>
        </defs>
        <rect width={w} height={h} fill={c.paper} />
        <text x={left} y={16} fontSize="12.5" fontWeight="600" fill={c.ink}>
          {short(yTitle, Math.floor(width / 14))}
        </text>
        {reference && (
          <g data-reference="">
            <line
              x1={right - 88}
              x2={right - 61}
              y1="12"
              y2="12"
              stroke={c.hot}
              strokeDasharray="5 4"
              strokeWidth="2"
            />
            <text x={right} y="16" textAnchor="end">
              初始曲線
            </text>
          </g>
        )}
        {ya.ticks.map((v, i) => (
          <g key={i}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v === 0 ? c.axis : c.grid} />
            <text x={left - 10} y={y(v) + 4} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {labels.map(({ x: v, label, anchor }, i) => (
          <g key={i}>
            {(scatter || curve) && (
              <line x1={x(v)} x2={x(v)} y1={top} y2={bottom} stroke={v === 0 ? c.axis : c.grid} />
            )}
            <text x={x(v)} y={bottom + (below ? 35 : 20)} textAnchor={anchor}>
              {label}
            </text>
          </g>
        ))}
        <text
          x={(left + right) / 2}
          y={h - 5}
          textAnchor="middle"
          fontWeight="550"
          fill={c.ink}
          fontSize="12.5"
        >
          {short(xTitle, Math.floor(width / 14))}
        </text>
        {bar &&
          usable.map((p, i) => {
            const dx = x(p.x),
              dy = y(p.y),
              neg = p.y < 0
            return (
              <g key={i}>
                <rect
                  data-bar=""
                  x={dx - barsize / 2}
                  y={Math.min(dy, baseline)}
                  width={barsize}
                  height={Math.abs(dy - baseline)}
                  rx={Math.min(5, barsize * 0.1, Math.abs(dy - baseline) * 0.1)}
                  fill={nearest === p ? c.hot : 'url(#fill' + uid + ')'}
                />
                {width / points.length > Math.max(37, fmt(p.y).length * 8 + 6) && (
                  <text x={dx} y={dy + (neg ? 15 : -8)} textAnchor="middle" fill={c.ink} fontWeight="550">
                    {fmt(p.y)}
                  </text>
                )}
              </g>
            )
          })}
        <g clipPath={'url(#clip' + uid + ')'}>
          {curve && segments.length === 1 && usable.length === points.length && (
            <path
              d={segments[0] + ' L' + right + ' ' + baseline + ' L' + left + ' ' + baseline + ' Z'}
              fill={'url(#fill' + uid + ')'}
            />
          )}
          {reference && (
            <path
              data-initial=""
              d={lines(reference).join(' ')}
              stroke={c.hot}
              strokeDasharray="6 5"
              strokeWidth="1.8"
              fill="none"
            />
          )}
          {segments.length > 0 && (
            <path
              data-series=""
              d={segments.join(' ')}
              stroke={c.main}
              strokeWidth="2.5"
              strokeLinejoin="round"
              fill="none"
              strokeLinecap="round"
            />
          )}
          {!bar &&
            !curve &&
            usable.map((p, i) => (
              <g key={i}>
                <circle
                  data-dot=""
                  cx={x(p.x)}
                  cy={y(p.y)}
                  r={scatter ? (points.length > 180 ? 3 : 6) : points.length > 100 ? 1.5 : 4.5}
                  stroke={c.paper}
                  strokeWidth={points.length > 180 ? 0.6 : 1.6}
                  fill={nearest === p ? c.hot : c.main}
                  fillOpacity={scatter ? 0.84 : 1}
                />
              </g>
            ))}
        </g>
        {scatter &&
          usable.length < 12 &&
          w > 500 &&
          usable.map((p, i) => (
            <text
              key={i}
              textAnchor={x(p.x) > right - 80 ? 'end' : 'start'}
              x={x(p.x) + (x(p.x) > right - 80 ? -10 : 10)}
              y={y(p.y) - 8}
              fontSize="11"
            >
              {short((p as Datum).name, 12)}
            </text>
          ))}
        {nearest && visible && !bar && (
          <g data-hover="">
            <line
              x1={x(nearest.x)}
              y1={top}
              x2={x(nearest.x)}
              y2={bottom}
              stroke={c.hot}
              strokeDasharray="4 4"
            />
            <circle
              cx={x(nearest.x)}
              cy={y(nearest.y)}
              r={5}
              fill={c.hot}
              stroke={c.paper}
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
      {nearest && visible && (
        <div
          className="plotTip"
          style={{
            left: Math.min(w - 164, Math.max(2, x(nearest.x) + (x(nearest.x) < right - 185 ? 14 : -163))),
            top: Math.max(4, y(nearest.y) - 76),
          }}
        >
          {scatter && detail?.name && <b>{detail.name}</b>}
          <span>
            {xTitle}　{detail?.label ?? fmt(nearest.x, 6)}
          </span>
          <span>
            {yTitle}　{fmt(nearest.y, 8)}
          </span>
        </div>
      )}
    </div>
  )
}
