import { useMemo, useEffect, useRef, useState } from 'react'
import { Download, Copy, ScanLine } from 'lucide-react'
import { Modal } from '../controls'
import { extract, nearest, type SelectionQuote } from '../../core/share/excerpts'
import { paint } from '../../core/share/paint'
import { download, notify, resolveAsset, useStore, activePaper } from '../../store/workspace'
import { selectedParts } from '../../core/readingMarks'
import { pageStyle, type TabDocument as Doc, type ReadingMark } from '../../types/document'
export function Excerpt({
  doc,
  selection,
  close,
  assetId,
}: {
  doc: Doc
  assetId?: string
  selection?: SelectionQuote
  close: () => void
}) {
  const style = pageStyle(doc)
  const paper = useStore(activePaper)
  const { name, passages, assets } = useMemo(() => extract(doc, selection), [doc.blocks, selection])
  const pinned = assets.find((item) => item.id === assetId)
  const linked =
    pinned &&
    passages
      .filter((v) => v.section === pinned.section)
      .sort((a, b) => Math.abs(a.line - pinned.line) - Math.abs(b.line - pinned.line))[0]
  const initial =
    linked ||
    passages.find((p) => p.selection) ||
    passages.find((p) => p.section === doc.section) ||
    passages[0]
  const [id, select] = useState(initial.id),
    [attachment, setAsset] = useState(assetId || nearest(initial, assets))
  const [chosen, choose] = useState<number[]>()
  function pair(id: string) {
    setAsset(id)
    choose(undefined)
  }
  const p = passages.find((v) => v.id === id) || passages[0],
    a = assets.find((v) => v.id === attachment)
  const columns = useMemo(() => {
    if (!a?.table) return []
    if (chosen?.length && chosen.every((j) => j < a.table!.headers.length)) return chosen
    const { headers, rows } = a.table
    const indices = headers.map((_, i) => i)
    if (headers.length <= 4) return indices
    // Retain the row label, then prefer varying numeric measures to constants.
    const metrics = indices
      .slice(1)
      .map((i) => {
        const values = rows.slice(0, 100).map((r) => r[i])
        const unique = new Set(values).size
        const numeric = values.filter((v) => /^[+−-]?[0-9.,]+%?$/.test(v)).length
        return { i, score: (unique > 1 ? 4 : 0) + (numeric > values.length / 2 ? 2 : 0) + unique / 1000 }
      })
      .sort((a, b) => b.score - a.score)
    return [
      0,
      ...metrics
        .slice(0, 3)
        .map((m) => m.i)
        .sort((a, b) => a - b),
    ]
  }, [a, chosen])
  const canvas = useRef<HTMLCanvasElement>(null),
    [notes, warn] = useState<string[]>([]),
    [error, fail] = useState(false)
  const [png, set] = useState<Blob>()
  useEffect(() => {
    let cancelled = false
    set(undefined)
    fail(false)
    warn([])
    const buffer = document.createElement('canvas')
    async function render() {
      const f = a?.figure
      const src =
        f &&
        (f.diagram !== undefined
          ? document.querySelector<HTMLImageElement>('#' + f.blockId + ' img')?.src
          : resolveAsset(doc, f.src))
      if (f && !src) throw Error('Unavailable')
      const result = await paint(buffer, style, paper, name, p, a, src, columns)
      if (cancelled) return
      const out = canvas.current!
      out.getContext('2d')!.drawImage(buffer, 0, 0)
      warn(result)
      buffer.toBlob((blob) => {
        if (!cancelled) {
          if (blob) set(blob)
          else fail(true)
        }
      })
    }
    render().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
    }
  }, [p, a, style, paper, columns])
  async function copy() {
    if (!png) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      notify('已複製摘頁圖片')
    } catch {
      notify('無法寫入剪貼板，請下載 PNG')
    }
  }
  return (
    <Modal title="圖文摘頁" close={close} cls="excerpt">
      <div className="excerptLayout">
        <div className="printPreview">
          <canvas
            width="1080"
            height="1440"
            ref={canvas}
            aria-label="摘頁預覽"
            style={{ visibility: png ? 'visible' : 'hidden' }}
          />
          {!png && <div>{error ? '無法載入這張圖片，請切換素材或選「僅文字」。' : '正在排版…'}</div>}
        </div>
        <div className="excerptSide">
          <div className="excerptIntro">
            <ScanLine />
            從原文摘一頁
          </div>
          <label>
            原文段落
            <select
              value={p.id}
              onChange={(e) => {
                const next = passages.find((v) => v.id === e.target.value)!
                select(next.id)
                if (!assetId) pair(nearest(next, assets))
              }}
            >
              {passages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.selection ? '當前選區' : 'L' + v.line + '　' + v.text.slice(0, 36)}
                </option>
              ))}
            </select>
          </label>
          <label>
            搭配素材
            <select value={attachment} onChange={(e) => pair(e.target.value)}>
              <option value="">僅文字</option>
              {assets.map((v) => (
                <option key={v.id} value={v.id}>
                  {'L' + v.line + '　' + (v.code ? '代碼 · ' : '') + v.name.slice(0, 44)}
                </option>
              ))}
            </select>
          </label>
          {a?.table && a.table.headers.length > 1 && (
            <div className="clipColumns">
              <div>
                顯示列 <small>已選 {columns.length} / 4</small>
              </div>
              <div>
                {a.table.headers.map((h, i) => {
                  const on = columns.includes(i)
                  return (
                    <button
                      key={i}
                      aria-pressed={on}
                      disabled={on ? columns.length === 1 : columns.length === 4}
                      title={h}
                      onClick={() =>
                        choose(on ? columns.filter((c) => c !== i) : [...columns, i].sort((x, y) => x - y))
                      }
                    >
                      {h || '第 ' + (i + 1) + ' 列'}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="excerptSource">
            <strong>{p.title}</strong>
            <span>
              原文第 {p.line} 行起{a && ' · 素材第 ' + a.line + ' 行起'}
            </span>
            {a && a.section !== p.section && <span>這份素材來自另一章節</span>}
          </div>
          {notes.length > 0 && <div className="excerptNotes">{notes.join('，')}，請核對預覽。</div>}
          <div className="grow" />
          <div className="formatHint">3 ∶ 4　·　1080 × 1440 px</div>
          <div className="excerptActions">
            <button className="open" disabled={!png} onClick={copy}>
              <Copy />
              複製圖片
            </button>
            <button
              className="primary"
              disabled={!png}
              onClick={() => {
                if (!png) return
                const url = URL.createObjectURL(png)
                download(url, doc.title.replace(/\.[^.]+$/, '') + '-摘頁-L' + p.line + '.png')
                setTimeout(() => URL.revokeObjectURL(url), 30000)
              }}
            >
              <Download />
              下載 PNG
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
export function useSelectionQuote(doc?: Doc) {
  const [quote, store] = useState<{
    selection?: SelectionQuote
    parts: ReadingMark['parts']
    x: number
    y: number
  }>()
  useEffect(() => {
    const reset = () => store(undefined)
    reset()
    function update() {
      const s = getSelection()
      if (!s?.rangeCount || s.isCollapsed) return reset()
      const r = s.getRangeAt(0),
        start = r.startContainer instanceof Element ? r.startContainer : r.startContainer.parentElement,
        el = start?.closest<HTMLElement>('[data-block]')
      if (
        !el ||
        el.closest('article') === null ||
        el.dataset.editing ||
        el.matches('.table,.figure,.math') ||
        start?.closest('.boxTools,.viewOnly,.meta') ||
        !s.toString().trim()
      )
        return reset()
      const parts = doc?.mode === 'read' && doc.parseStatus === 'ready' ? selectedParts(r) : []
      const text = s.toString().trim().replace(/\r\n?/g, '\n')
      const root = el.querySelector('.prose,.codeBody')
      let occurrence = 0
      if (root?.contains(r.startContainer)) {
        const before = r.cloneRange()
        before.selectNodeContents(root)
        before.setEnd(r.startContainer, r.startOffset)
        occurrence = before.toString().split(text).length - 1
      }
      const endId = parts.at(-1)?.blockId
      const selection =
        el.contains(r.endContainer) || parts.length > 1 ? { id: el.id, text, endId, occurrence } : undefined
      if (!selection && !parts.length) return reset()
      const box = r.getBoundingClientRect()
      const half = (parts.length ? 79 : 0) + (selection ? 99 : 0)
      store({
        parts,
        selection,
        x: Math.max(half + 6, Math.min(innerWidth - half - 6, box.left + box.width / 2)),
        y: Math.max(6, Math.min(innerHeight - 48, box.top > 54 ? box.top - 49 : box.bottom + 7)),
      })
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('scroll', reset, true)
    return () => {
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('scroll', reset, true)
    }
  }, [doc?.id, doc?.revision, doc?.mode, doc?.parseStatus])
  return { quote, clear: () => store(undefined) }
}
