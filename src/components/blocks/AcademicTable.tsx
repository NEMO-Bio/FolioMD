import { ChartButton } from '../visual/Visualize'
import { ShareButton } from './ShareButton'
import { toLatex } from '../../core/export'
import { downloadText } from '../../store/workspace'
import { numericColumn } from '../../core/visual/table'
import { useState, useLayoutEffect, useMemo, useRef } from 'react'
import {
  AlignLeft,
  AlignRight,
  AlignCenter,
  Check,
  Minus,
  Plus,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
  Maximize2,
  Pencil,
  X,
  Copy,
} from 'lucide-react'
import type { ExtractedTable as Table, Align } from '../../types/document'
import { Icon, Item, Menu } from '../controls'
import { copy } from '../../store/workspace'
import { patchTable, asDelimited } from '../../core/patch/serializeTable'
import type { BlockProps } from '../../core/plugins/registry'
export function TableCopy({ table: t, raw }: { table: Table; raw: string }) {
  return (
    <Menu
      trigger={
        <button className="subButton">
          <Copy />
          複製
        </button>
      }
    >
      {['Markdown', 'CSV', 'TSV · Excel'].map((s, i) => (
        <Item key={s} onSelect={() => copy(i ? asDelimited(t, i === 1 ? ',' : '\t') : raw)}>
          {s}
        </Item>
      ))}
      <Item onSelect={() => copy(toLatex(t))}>LaTeX</Item>
      <hr />
      <Item
        onSelect={() =>
          downloadText('\ufeff' + asDelimited(t, ','), 'Table-' + t.index + '.csv', 'text/csv')
        }
      >
        下載 CSV
      </Item>
    </Menu>
  )
}
export function TableView({ table: t, start }: { table: Table; start?: (r: number, c: number) => void }) {
  const [sort, order] = useState({ c: -1, dir: 1 })
  const numbers = useMemo(() => t.headers.map((_, i) => numericColumn(t, i)), [t])
  const rows = t.rows.map((row, i) => ({ i: i + 1, row }))
  const { c, dir } = sort
  if (c >= 0 && c < t.headers.length) {
    const values = numbers[c]
    rows.sort((a, b) => {
      if (!values) return dir * a.row[c].localeCompare(b.row[c], 'zh', { numeric: true })
      const x = values[a.i - 1],
        y = values[b.i - 1]
      if (x === null || y === null) return Number(x === null) - Number(y === null)
      return dir * (x - y)
    })
  }
  const style = (j: number): React.CSSProperties => ({
    // Keep explicit Markdown alignments visible while editing.
    textAlign: numbers[j] && !start ? 'right' : t.alignments[j] || (numbers[j] ? 'right' : 'left'),
  })
  return (
    <div className="tableScroll">
      <table>
        <thead>
          <tr>
            {t.headers.map((h, j) => (
              <th key={j} style={style(j)} onDoubleClick={() => start?.(0, j)}>
                <button
                  onClick={() => order({ c: c === j && dir === -1 ? -1 : j, dir: c === j ? -dir : 1 })}
                  title={'按 ' + h + ' 排序'}
                >
                  <span dangerouslySetInnerHTML={{ __html: t.html[0][j] }} />
                  {c === j ? dir === 1 ? <ArrowUp /> : <ArrowDown /> : <ChevronsUpDown />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ i, row }) => (
            <tr key={i}>
              {row.map((_, j) => (
                <td
                  key={j}
                  title="右鍵批註單元格"
                  data-row={i}
                  data-col={j}
                  style={style(j)}
                  onDoubleClick={() => start?.(i, j)}
                  dangerouslySetInnerHTML={{ __html: t.html[i][j] }}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function AcademicTable({ block, doc, edit, finish, editing, show }: BlockProps) {
  const t = doc.tables.find((t) => t.blockId === block.id)!
  const [cell, at] = useState([0, 0]),
    [data, set] = useState<string[][]>([]),
    [align, alignTo] = useState<Align[]>([])
  const ref = useRef<HTMLDivElement>(null)
  const [row, col] = cell
  useLayoutEffect(() => {
    if (editing) {
      set([t.headers, ...t.rows].map((r) => r.slice()))
      alignTo(t.alignments.slice())
    }
  }, [editing])
  useLayoutEffect(() => {
    if (editing && data.length) {
      const input = ref.current?.querySelectorAll('input')[row * align.length + col]
      input?.focus({ preventScroll: true })
      input?.select()
    }
  }, [editing, data.length, align.length])
  function apply() {
    if (
      !data.length ||
      (JSON.stringify([t.headers, ...t.rows]) === JSON.stringify(data) &&
        String(t.alignments) === String(align))
    )
      return finish()
    finish(patchTable(block, t, data, align))
  }
  function rowChange(add: boolean) {
    if (add) {
      set(
        data.toSpliced(
          row + 1,
          0,
          align.map(() => ''),
        ),
      )
      at([row + 1, col])
    } else if (row > 0) {
      set(data.toSpliced(row, 1))
      at([row - 1, col])
    }
  }
  function colChange(add: boolean) {
    if (add) {
      set(data.map((r) => r.toSpliced(col + 1, 0, '')))
      alignTo(align.toSpliced(col + 1, 0, null))
      at([row, col + 1])
    } else if (align.length > 1) {
      set(data.map((r) => r.toSpliced(col, 1)))
      alignTo(align.toSpliced(col, 1))
      at([row, Math.max(0, col - 1)])
    }
  }
  const start = (r: number, c: number) => {
    at([r, c])
    edit()
  }
  if (!editing)
    return (
      <div className="academic" onDoubleClick={(e) => e.stopPropagation()}>
        <div className="boxTools">
          {!/^((?:附)?表|Table)\s*\d+[\s.：:｜|—-]/i.test(t.title) && <b>表 {t.index}</b>}
          <span>
            {t.rows.length} 行 × {t.headers.length} 列
          </span>
          <div className="grow" />
          {doc.mode === 'dev' && (
            <button className="subButton" onClick={() => start(0, 0)}>
              <Pencil />
              編輯
            </button>
          )}
          <ChartButton table={t} />
          <ShareButton id={t.id} label="從表格製作摘頁" />
          <TableCopy table={t} raw={block.rawMarkdown} />
          <Icon label="放大表格" onClick={() => show(t)}>
            <Maximize2 />
          </Icon>
        </div>
        <TableView table={t} start={doc.mode === 'dev' ? start : undefined} />
      </div>
    )
  return (
    <div
      className="academic"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) apply()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          finish()
        }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          apply()
        }
      }}
    >
      <div className="boxTools" onMouseDown={(e) => e.preventDefault()}>
        行
        <Icon label="新增行" onClick={() => rowChange(true)}>
          <Plus />
        </Icon>
        <Icon label="刪除行" disabled={!row} onClick={() => rowChange(false)}>
          <Minus />
        </Icon>
        列
        <Icon label="新增列" onClick={() => colChange(true)}>
          <Plus />
        </Icon>
        <Icon label="刪除列" disabled={align.length === 1} onClick={() => colChange(false)}>
          <Minus />
        </Icon>
        {(
          [
            ['left', AlignLeft, '左對齊'],
            ['center', AlignCenter, '居中'],
            ['right', AlignRight, '右對齊'],
          ] as const
        ).map(([a, Symbol, label]) => (
          <Icon
            key={a}
            label={label}
            aria-pressed={align[col] === a}
            onClick={() => alignTo(align.with(col, a))}
          >
            <Symbol />
          </Icon>
        ))}
        <div className="grow" />
        <Icon label="取消編輯" onClick={() => finish()}>
          <X />
        </Icon>
        <Icon label="提交表格" className="primary" onClick={apply}>
          <Check />
        </Icon>
      </div>
      <div className="tableScroll">
        <table>
          <tbody>
            {data.map((r, i) => (
              <tr key={i} data-header={i === 0 || undefined}>
                {r.map((s, j) => (
                  <td className="cell" key={j}>
                    <input
                      aria-label={`第 ${i + 1} 行第 ${j + 1} 列`}
                      value={s}
                      style={{
                        textAlign: align[j] || 'left',
                        width: Math.min(400, Math.max(110, s.length * 11 + 30)),
                      }}
                      onFocus={() => at([i, j])}
                      onChange={(e) => set(data.with(i, r.with(j, e.target.value)))}
                      onKeyDown={(e) => {
                        if (e.key === 'Tab' && !e.shiftKey && i === data.length - 1 && j === r.length - 1) {
                          e.preventDefault()
                          at([i + 1, 0])
                          set([...data, align.map(() => '')])
                        }
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
