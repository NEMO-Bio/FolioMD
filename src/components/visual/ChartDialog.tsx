import type { Paper } from '../../core/papers'
import { useRef, useState, useMemo } from 'react'
import {
  ChartColumn,
  ChartScatter,
  ChartLine,
  Download,
  RotateCcw,
  Plus,
  Minus,
  Sparkles,
  ArrowRightLeft,
  Copy,
  Check,
} from 'lucide-react'
import katex from 'katex'
import { Icon, Modal } from '../controls'
import { useStore, download, notify, activePaper } from '../../store/workspace'
import {
  sample,
  shortest,
  nodes,
  edges,
  distance,
  type Formula,
  type Curve,
} from '../../core/visual/formula'
import { series, choose, axisName, type Dataset, type Kind } from '../../core/visual/table'
import { Plot, fmt, palette } from './Plot'
import type { ReactNode } from 'react'
type Input = Formula | { kind: 'table'; data: Dataset; title: string }
type Close = { close: () => void }
const kinds = {
  bar: ['柱狀圖', ChartColumn],
  line: ['折線圖', ChartLine],
  scatter: ['散點圖', ChartScatter],
} as const

async function png(svg: SVGSVGElement, title: string, note: string, theme: Paper) {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('[data-hover]').forEach((el) => el.remove())
  const { width: w, height: h } = svg.viewBox.baseVal
  copy.setAttribute('width', String(w))
  copy.setAttribute('height', String(h))
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }),
  )
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d')!
    const scale = Math.max(2, Math.ceil(1400 / w))
    canvas.width = (w + 56) * scale
    canvas.height = (h + 133) * scale
    ctx.scale(scale, scale)
    const c = palette(theme)
    ctx.fillStyle = c.paper
    ctx.fillRect(0, 0, w + 56, h + 133)
    ctx.fillStyle = c.main
    ctx.fillRect(28, 27, 4, 23)
    ctx.font = '600 19px "PingFang SC", sans-serif'
    ctx.fillStyle = c.ink
    ctx.fillText(title, 43, 46, w - 16)
    ctx.drawImage(img, 28, 75, w, h)
    ctx.fillStyle = c.mute
    ctx.font = '13px "PingFang SC", sans-serif'
    ctx.fillText(note, 28, h + 108, w)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject())),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
function Frame({
  title,
  caption,
  note,
  children,
  close,
  empty = false,
}: Close & { title: string; caption: string; note: string; children: ReactNode; empty?: boolean }) {
  const panel = useRef<HTMLDivElement>(null)
  const theme = useStore(activePaper)
  const [result, setResult] = useState('')
  async function save(copy: boolean) {
    const svg = panel.current?.querySelector<SVGSVGElement>('svg.chartGraphic')
    if (!svg) return
    try {
      const image = png(svg, caption, note, theme)
      if (copy) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })])
        setResult('已複製')
        setTimeout(() => setResult(''), 1600)
      } else {
        const url = URL.createObjectURL(await image)
        download(url, title + '.png')
        setTimeout(() => URL.revokeObjectURL(url), 15000)
      }
    } catch {
      notify(copy ? '複製失敗，請下載 PNG' : '圖片生成失敗')
    }
  }
  return (
    <Modal title={title} close={close} cls="chartDialog">
      <div ref={panel} className="chartContent">
        {children}
      </div>
      <div className="chartFooter">
        <div aria-live="polite">{note}</div>
        <button className="subButton" disabled={empty} onClick={() => save(true)}>
          {result ? <Check /> : <Copy />}
          {result || '複製圖片'}
        </button>
        <button className="primary" disabled={empty} onClick={() => save(false)}>
          <Download />
          下載 PNG
        </button>
      </div>
    </Modal>
  )
}

function TableChart({ data, caption, close }: Close & { data: Dataset; caption: string }) {
  const { cols, measures, recommended } = data
  const [plan, change] = useState(recommended)
  const { kind, x, y } = plan
  const theme = useStore(activePaper)
  const { points, skipped } = useMemo(() => series(data, plan), [plan, data])
  const count = cols[x].values.length - skipped
  const auto = kind === recommended.kind && x === recommended.x && y === recommended.y
  const reason =
    kind === 'bar'
      ? '按類別比較'
      : kind === 'line'
        ? cols[x].time
          ? '按時間排列'
          : '按橫軸順序連線'
        : '比較兩個數值指標'
  const max = kind === 'bar' ? 60 : 2000
  const [page, turn] = useState(0)
  const shown = points.slice(page * max, (page + 1) * max)
  const note =
    count +
    ' 行有效' +
    (skipped ? ' · ' + skipped + ' 行缺失' : '') +
    ' · ' +
    reason +
    (points.length > max ? ' · 第 ' + (page * max + 1) + '–' + (page * max + shown.length) + ' 項' : '')
  const indexed = kind === 'bar' ? shown.map((p, i) => ({ ...p, x: i })) : shown
  const axes = kind === 'scatter' ? measures : cols.filter((c) => c.count > 0)
  function reset() {
    change(recommended)
    turn(0)
  }
  return (
    <Frame
      title="表格可視化"
      close={close}
      caption={caption}
      note={note}
      empty={!shown.some((p) => Number.isFinite(p.y))}
    >
      <div className="chartBar">
        <div className="chartTypes">
          {(Object.keys(kinds) as Kind[]).map((k) => {
            const [label, Glyph] = kinds[k]
            const disabled = k === 'scatter' && measures.length < 2
            return (
              <button
                key={k}
                aria-pressed={kind === k}
                disabled={disabled}
                title={disabled ? '散點圖需要兩列數值' : label}
                onClick={() => {
                  if (kind !== k) {
                    turn(0)
                    change(choose(data, k, plan))
                  }
                }}
              >
                <Glyph />
                {label}
              </button>
            )
          })}
        </div>
        {auto ? (
          <span className="subButton suggest">
            <Sparkles />
            推薦圖表
          </span>
        ) : (
          <button className="subButton suggest" onClick={reset}>
            <Sparkles />
            恢復推薦
          </button>
        )}
      </div>
      <div className="chartSelect">
        <label>
          橫軸
          <select
            aria-label="橫軸"
            value={x}
            onChange={(e) => {
              turn(0)
              change({ ...plan, x: +e.target.value })
            }}
          >
            {axes.map((c) => (
              <option key={c.id} value={c.id} disabled={c.id === y}>
                {axisName(c)}
              </option>
            ))}
          </select>
        </label>
        <Icon
          label="交換座標軸"
          disabled={!measures.includes(cols[x])}
          onClick={() => {
            turn(0)
            change({ kind, x: y, y: x })
          }}
        >
          <ArrowRightLeft />
        </Icon>
        <label>
          縱軸
          <select
            aria-label="縱軸"
            value={y}
            onChange={(e) => {
              turn(0)
              change({ ...plan, y: +e.target.value })
            }}
          >
            {measures.map((c) => (
              <option key={c.id} value={c.id} disabled={c.id === x}>
                {axisName(c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="chartCaption">{caption}</div>
      <Plot
        points={indexed}
        kind={kind}
        xTitle={axisName(cols[x])}
        yTitle={axisName(cols[y])}
        theme={theme}
      />
      {points.length > max && (
        <div className="plotPages">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            上一頁
          </button>
          {page + 1} / {Math.ceil(points.length / max)}
          <button disabled={(page + 1) * max >= points.length} onClick={() => turn(page + 1)}>
            下一頁
          </button>
        </div>
      )}
    </Frame>
  )
}

function Equation({ tex }: { tex: string }) {
  const html = useMemo(
    () => katex.renderToString(tex, { trust: false, throwOnError: false, maxSize: 100, maxExpand: 500 }),
    [tex],
  )
  return <div className="plotFormula" dangerouslySetInnerHTML={{ __html: html }} />
}
function FunctionChart({ curve, close }: Close & { curve: Curve }) {
  const theme = useStore(activePaper)
  const defaults = useMemo(
    () => Object.fromEntries(curve.params.map((k) => [k, /^[cdhμφ]$/.test(k) ? 0 : 1])),
    [curve],
  )
  const [params, update] = useState<Record<string, number>>(defaults)
  const [span, zoom] = useState(6)
  const [center, pan] = useState(0)
  const pts = useMemo(
    () => sample(curve, params, center - span, center + span),
    [curve, params, center, span],
  )
  const changed = curve.params.some((k) => params[k] !== defaults[k])
  const reference = useMemo(() => {
    if (!changed) return
    const initial = sample(curve, defaults, center - span, center + span)
    return initial.some((p) => Number.isFinite(p.y)) ? initial : undefined
  }, [curve, defaults, center, span, changed])
  const name = curve.variable
  const notice = [
    name + ' ∈ [' + fmt(center - span) + ', ' + fmt(center + span) + ']',
    ...curve.params.map((k) => k + ' = ' + params[k]),
  ].join('   ·   ')
  function reset() {
    update(defaults)
    zoom(6)
    pan(0)
  }
  return (
    <Frame
      title="公式可視化"
      caption={curve.tex.replace(/\\(sin|cos|tan|ln|log|exp)/g, '$1').replace(/\\(?:left|right)/g, '')}
      note={notice}
      close={close}
      empty={!pts.some((p) => Number.isFinite(p.y))}
    >
      <div className="formulaBar">
        <Equation tex={curve.tex} />
        <div className="plotZoom">
          <Icon label="左移" disabled={center <= -100} onClick={() => pan(center - span * 0.5)}>
            ←
          </Icon>
          <Icon label="縮小範圍" disabled={span <= 0.1} onClick={() => zoom(span / 2)}>
            <Plus />
          </Icon>
          <Icon label="擴大範圍" disabled={span >= 96} onClick={() => zoom(span * 2)}>
            <Minus />
          </Icon>
          <Icon label="右移" disabled={center >= 100} onClick={() => pan(center + span * 0.5)}>
            →
          </Icon>
          <Icon label="重置曲線" onClick={reset}>
            <RotateCcw />
          </Icon>
        </div>
      </div>
      <Plot
        points={pts}
        reference={reference}
        kind="curve"
        xTitle={name}
        yTitle={'f(' + name + ')'}
        theme={theme}
      />
      {!!curve.params.length && (
        <div className="plotSliders">
          {curve.params.map((k) => (
            <label key={k}>
              <i>{k}</i>
              <input
                type="range"
                aria-label={'參數 ' + k}
                min="-5"
                max="5"
                step="0.05"
                value={params[k]}
                onChange={(e) => update({ ...params, [k]: Number(e.target.value) })}
              />
              <output>{params[k].toFixed(2)}</output>
            </label>
          ))}
        </div>
      )}
    </Frame>
  )
}
function PathChart({ tex, close }: Close & { tex: string }) {
  const c = palette(useStore(activePaper))
  const [pair, select] = useState([0, 6])
  const [start, end] = pair
  const { path, total } = shortest(start, end)
  const name = (i: number) => String.fromCharCode(65 + i)
  function pick(n: number) {
    if (n !== end) select([end, n])
  }
  return (
    <Frame
      title="最短路徑可視化"
      caption={'最短路徑    ' + path.map(name).join(' → ') + '     •     ' + total.toFixed(3)}
      close={close}
      note="示例圖 · 邊權為歐氏距離，路徑按未舍入的邊長計算"
    >
      <Equation tex={tex} />
      <div className="chartSelect pathSelect">
        {['起點', '終點'].map((label, i) => (
          <label key={label}>
            {label}
            <select
              aria-label={label}
              value={pair[i]}
              onChange={(e) => select(pair.toSpliced(i, 1, +e.target.value))}
            >
              {nodes.map((_, j) => (
                <option key={j} value={j} disabled={pair[1 - i] === j}>
                  {name(j)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button className="subButton" onClick={() => select([0, 6])}>
          <RotateCcw />
          重置
        </button>
      </div>
      <svg
        viewBox="0 0 750 340"
        className="chartGraphic network"
        fontFamily="Inter, sans-serif"
        role="group"
        aria-label="示例鄰接圖"
      >
        <rect width="750" height="340" fill={c.paper} />
        {edges.map(([i, j]) => {
          const [a, b] = nodes[i],
            [d, e] = nodes[j]
          const active =
            path.includes(i) && path.includes(j) && Math.abs(path.indexOf(i) - path.indexOf(j)) === 1
          return (
            <g key={i + '-' + j}>
              <line
                x1={a}
                y1={b}
                x2={d}
                y2={e}
                stroke={active ? c.main : c.axis}
                strokeWidth={active ? 4 : 1.5}
                strokeDasharray={active ? undefined : '4 4'}
              />
              <text
                x={(a + d) / 2}
                y={(b + e) / 2 + 4}
                textAnchor="middle"
                stroke={c.paper}
                strokeWidth="8"
                paintOrder="stroke"
                fontSize="14"
                fontWeight={active ? 650 : 450}
                fill={active ? c.main : c.mute}
              >
                {distance(i, j).toFixed(2)}
              </text>
            </g>
          )
        })}
        {nodes.map(([x, y], i) => (
          <g
            key={i}
            role="button"
            aria-label={'節點 ' + name(i)}
            tabIndex={0}
            onClick={() => pick(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                pick(i)
              }
            }}
          >
            <circle
              cx={x}
              cy={y}
              r="19"
              fill={i === start ? c.hot : i === end ? c.main : c.paper}
              stroke={path.includes(i) ? (i === start ? c.hot : c.main) : c.axis}
              strokeWidth="2.5"
            />
            <text
              x={x}
              y={y + 6}
              fontSize="16"
              fontWeight="650"
              textAnchor="middle"
              fill={pair.includes(i) ? c.paper : c.ink}
            >
              {name(i)}
            </text>
          </g>
        ))}
      </svg>
      <div className="routeSummary">
        <strong>{path.map(name).join(' → ')}</strong>
        <span>
          最短距離　<b>{total.toFixed(3)}</b>
        </span>
      </div>
    </Frame>
  )
}

export default function ChartDialog({ input, close }: Close & { input: Input }) {
  return input.kind === 'table' ? (
    <TableChart data={input.data} caption={input.title} close={close} />
  ) : input.kind === 'path' ? (
    <PathChart tex={input.tex} close={close} />
  ) : (
    <FunctionChart curve={input} close={close} />
  )
}
