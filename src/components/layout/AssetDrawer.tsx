import { words as w } from '../../core/review'
import { NotesPanel } from '../review/Review'
import { useState, useEffect, useRef } from 'react'
import { ListTree, Images, Table2, ChevronDown, ChevronRight, LocateFixed } from 'lucide-react'
import { AssetExtractorRegistry, type PanelProps } from '../../core/plugins/registry'
import { Picture, Caption } from '../blocks/FigureBlock'
import { update } from '../../store/workspace'
import { Icon } from '../controls'
import { TableCopy } from '../blocks/AcademicTable'
import { numericColumn } from '../../core/visual/table'
import type { ExtractedTable } from '../../types/document'
function Outline({ doc, jump }: PanelProps) {
  const [collapsed, set] = useState<string[]>([])
  const active = doc.section || doc.headings[0]?.blockId
  const current = useRef<HTMLDivElement>(null)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  if (!doc.headings.length) return <p className="empty">當前文檔沒有標題</p>
  const min = Math.min(...doc.headings.map((h) => h.depth))
  let hidden = 5
  return (
    <nav aria-label="文檔目錄">
      {doc.headings.map((h, i) => {
        if (h.depth > hidden) return null
        const folded = collapsed.includes(h.blockId)
        hidden = folded ? h.depth : 5
        const nested = doc.headings[i + 1]?.depth > h.depth
        return (
          <div
            className={'outlineRow ' + (active === h.blockId ? 'here ' : '') + (h.depth > 2 ? 'minor' : '')}
            key={h.blockId}
            style={{ paddingLeft: 8 + Math.max(0, h.depth - min) * 15 }}
            ref={active === h.blockId ? current : undefined}
          >
            {nested ? (
              <Icon
                label={folded ? '展開章節' : '收起章節'}
                onClick={() =>
                  set(folded ? collapsed.filter((v) => v !== h.blockId) : [...collapsed, h.blockId])
                }
              >
                {folded ? <ChevronRight /> : <ChevronDown />}
              </Icon>
            ) : (
              <span className="spacer" />
            )}
            <button title={h.text} onClick={() => jump(h.blockId)} className="truncate">
              {h.text}
            </button>
          </div>
        )
      })}
    </nav>
  )
}
function Figures({ doc, show, jump }: PanelProps) {
  if (!doc.figures.length) return <p className="empty">當前文檔沒有圖片</p>
  return doc.figures.map((f) => (
    <div key={f.id} className="asset">
      <button className="thumb" onClick={() => show(f)}>
        <Picture f={f} doc={doc} />
      </button>
      <div>
        <button className="assetLabel" onClick={() => show(f)}>
          <Caption f={f} />
        </button>
        <Icon label="定位到正文" onClick={() => jump(f.blockId)}>
          <LocateFixed />
        </Icon>
      </div>
    </div>
  ))
}
function TableThumbnail({ table: t }: { table: ExtractedTable }) {
  const headers = t.headers.slice(0, 4)
  const numbers = headers.map((_, j) => !!numericColumn(t, j) || undefined)
  return (
    <table>
      <thead>
        <tr>
          {headers.map((s, j) => (
            <th key={j} data-number={numbers[j]}>
              {s}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.slice(0, 3).map((row, i) => (
          <tr key={i}>
            {row.slice(0, 4).map((s, j) => (
              <td key={j} data-number={numbers[j]}>
                {s.replace(/^`([^`]+)`$/, '$1')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
function Tables({ doc, show, jump }: PanelProps) {
  if (!doc.tables.length) return <p className="empty">當前文檔沒有表格</p>
  return doc.tables.map((t) => (
    <div key={t.id} className="asset">
      <button onClick={() => show(t)} className="assetLabel">
        {t.title}
      </button>
      <button className="thumb" onClick={() => show(t)}>
        <TableThumbnail table={t} />
      </button>
      <div>
        <small>
          {t.rows.length} 行 × {t.headers.length} 列
        </small>
        <div className="grow" />
        <TableCopy table={t} raw={doc.blocks.find((b) => b.id === t.blockId)!.rawMarkdown} />
        <Icon label="定位到正文" onClick={() => jump(t.blockId)}>
          <LocateFixed />
        </Icon>
      </div>
    </div>
  ))
}
AssetExtractorRegistry.set('outline', { label: '綱要', icon: ListTree, render: Outline })
AssetExtractorRegistry.set('figures', { label: '圖錄', icon: Images, render: Figures })
AssetExtractorRegistry.set('tables', { label: '表譜', icon: Table2, render: Tables })
export default function AssetDrawer(p: PanelProps) {
  const tab = p.doc.drawer
  const Panel = AssetExtractorRegistry.get(tab)?.render
  return (
    <>
      <button aria-label="收起側欄" className="scrim" onClick={() => update(p.doc.id, { drawer: '' })} />
      <aside>
        <div className="assetTabs">
          {Array.from(AssetExtractorRegistry, ([key, { label }]) => (
            <button key={key} aria-pressed={key === tab} onClick={() => update(p.doc.id, { drawer: key })}>
              {label}
            </button>
          ))}
          <button
            className="noteTab"
            aria-pressed={tab === 'review'}
            aria-label={w.notes}
            onClick={() => update(p.doc.id, { drawer: 'review' })}
          >
            {w.notes}
            {!!p.doc.review.notes.length && <sup>{p.doc.review.notes.length}</sup>}
          </button>
        </div>
        <div key={tab} className="assets">
          {tab === 'review' ? <NotesPanel doc={p.doc} jump={p.jump} /> : Panel && <Panel {...p} />}
        </div>
      </aside>
    </>
  )
}
