import { pageStyle } from '../../types/document'
import { useRef, useState, useLayoutEffect, useEffect, type CSSProperties } from 'react'
import { ArrowUp, ArrowDown, X, LoaderCircle } from 'lucide-react'
import type { EditorView } from '@codemirror/view'
import SourceEditor, { highlight } from '../editor/SourceEditor'
import { Byline } from '../review/Review'
import { BlockWrapper } from '../blocks/BlockWrapper'
import { Viewer } from '../modals/Viewer'
import AssetDrawer from './AssetDrawer'
import type { TabDocument, DocumentBlock } from '../../types/document'
import type { Asset } from '../../core/plugins/registry'
import { update, get, useStore } from '../../store/workspace'
import { Icon } from '../controls'
function Search({ root, close }: { root: HTMLElement | null; close: () => void }) {
  const [s, query] = useState(''),
    [i, at] = useState(0),
    [matches, found] = useState<Range[]>([])
  useEffect(() => {
    if (!root || !s) {
      found([])
      return
    }
    const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
      rs: Range[] = []
    for (let node = tree.nextNode(); node; node = tree.nextNode()) {
      if (node.parentElement?.closest('button,math,.meta,.boxTools')) continue
      const str = node.textContent!.toLowerCase()
      for (let k = 0; (k = str.indexOf(s.toLowerCase(), k)) !== -1; k += s.length) {
        const r = new Range()
        r.setStart(node, k)
        r.setEnd(node, k + s.length)
        rs.push(r)
      }
    }
    found(rs)
    at(0)
  }, [s, root])
  useEffect(() => {
    const r = matches[i]
    if (!r) return
    r.startContainer.parentElement?.scrollIntoView({ block: 'center' })
    if ('highlights' in CSS) {
      CSS.highlights.set('matches', new Highlight(...matches))
      CSS.highlights.set('selected', new Highlight(r))
    }
    return () => {
      if ('highlights' in CSS) {
        CSS.highlights.delete('matches')
        CSS.highlights.delete('selected')
      }
    }
  }, [matches, i])
  const next = (dir: number) => at((i + dir + matches.length) % Math.max(matches.length, 1))
  return (
    <div className="search">
      <input
        autoFocus
        placeholder="查找正文"
        value={s}
        onChange={(e) => query(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
          if (e.key === 'Enter') next(e.shiftKey ? -1 : 1)
        }}
      />
      {matches.length ? i + 1 : 0}/{matches.length}
      <Icon label="上一個" onClick={() => next(-1)}>
        <ArrowUp />
      </Icon>
      <Icon label="下一個" onClick={() => next(1)}>
        <ArrowDown />
      </Icon>
      <Icon label="關閉查找" onClick={close}>
        <X />
      </Icon>
    </div>
  )
}
export function SplitWorkbench({
  doc,
  search,
  closeSearch,
}: {
  doc: TabDocument
  search: boolean
  closeSearch: () => void
}) {
  const reader = useRef<HTMLDivElement>(null),
    panes = useRef<HTMLDivElement>(null),
    source = useRef<EditorView | null>(null)
  const [asset, show] = useState<Asset>()
  const lock = useRef({ from: '', until: 0 }),
    drag = useRef(false)
  const { size, wide } = useStore()
  const style = pageStyle(doc)
  const developer = doc.mode === 'dev'
  const priorMode = useRef(doc.mode)
  useLayoutEffect(() => {
    if (priorMode.current === doc.mode) return
    priorMode.current = doc.mode
    const id = doc.section
    if (reader.current)
      reader.current.scrollTop =
        id && id !== doc.headings[0]?.blockId
          ? Math.max(0, (document.getElementById(id)?.offsetTop || 0) - 25)
          : 0
  }, [doc.mode])
  function prevent(from: string, ms = 160) {
    lock.current = { from, until: Date.now() + ms }
  }
  function busy(from: string) {
    return lock.current.from === from && Date.now() < lock.current.until
  }
  function link(b: DocumentBlock, scroll: boolean) {
    if (!source.current || (busy('source') && !scroll)) return
    prevent('reader')
    highlight(source.current, b.position.startLine, b.position.endLine, true)
  }
  function fromSource(line: number, ratio: number) {
    if (!reader.current || busy('reader') || !developer) return
    prevent('source')
    const r = reader.current
    const b = doc.blocks.findLast((b) => b.position.startLine <= line && document.getElementById(b.id))
    const el = b && document.getElementById(b.id)
    if (ratio < 0.002) r.scrollTop = 0
    else if (ratio > 0.995) r.scrollTop = r.scrollHeight
    else if (b && el)
      r.scrollTop =
        el.offsetTop -
        35 +
        ((line - b.position.startLine) * el.offsetHeight) / (b.position.endLine - b.position.startLine + 1)
  }
  function onScroll() {
    const r = reader.current!
    const progress = Math.min(
      100,
      Math.round((100 * r.scrollTop) / Math.max(1, r.scrollHeight - r.clientHeight)),
    )
    const section =
      (progress === 100
        ? doc.headings.at(-1)
        : doc.headings.findLast(
            (h) => (document.getElementById(h.blockId)?.offsetTop ?? Infinity) <= r.scrollTop + 85,
          )
      )?.blockId ||
      doc.headings[0]?.blockId ||
      ''
    const live = get().tabs.find((t) => t.id === doc.id)
    update(doc.id, {
      scroll: r.scrollTop,
      progress,
      section,
      ...(live && progress > live.review.progress ? { review: { ...live.review, progress } } : {}),
    })
    if (source.current && !busy('source')) {
      const b = doc.blocks.findLast(
        (b) => (document.getElementById(b.id)?.offsetTop ?? Infinity) <= r.scrollTop + 55,
      )
      if (!b) return
      const el = document.getElementById(b.id)!
      const fraction = Math.min(1, Math.max(0, (r.scrollTop + 45 - el.offsetTop) / el.offsetHeight))
      const num = b.position.startLine + Math.round(fraction * (b.position.endLine - b.position.startLine))
      const view = source.current
      prevent('reader')
      const top = view.lineBlockAt(view.state.doc.line(Math.min(num, view.state.doc.lines)).from).top
      view.scrollDOM.scrollTop =
        progress === 100 ? view.scrollDOM.scrollHeight : r.scrollTop === 0 ? 0 : Math.max(0, top - 32)
    }
  }
  useLayoutEffect(() => {
    prevent('reader', 500)
    if (reader.current) reader.current.scrollTop = doc.scroll
  }, [doc.review.reviewId])
  useEffect(() => {
    if (!doc.blocks.length) return
    const r = reader.current!
    const restore = () => {
      const tab = get().tabs.find((t) => t.id === doc.id)
      if (tab && r.scrollTop === 0 && tab.scroll > 0) r.scrollTop = tab.scroll
    }
    restore()
    r.addEventListener('load', restore, true)
    return () => r.removeEventListener('load', restore, true)
  }, [doc.blocks])
  useLayoutEffect(() => {
    if (!developer || !source.current) return
    const r = reader.current!
    const pos = doc.blocks.findLast(
      (b) => (document.getElementById(b.id)?.offsetTop ?? Infinity) <= r.scrollTop + 55,
    )
    if (pos && !doc.sourceScroll) link(pos, true)
  }, [developer])
  function jump(id: string) {
    if (innerWidth < 1024) update(doc.id, { drawer: '' })
    const el = document.getElementById(id)
    if (el)
      reader.current?.scrollTo({
        top: el.classList.contains('titleBlock') ? 0 : el.offsetTop - 25,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }
  function ratio(n: number) {
    update(doc.id, { ratio: Math.max(24, Math.min(73, n)) })
  }
  return (
    <div
      className={'workarea ' + style + (wide ? ' wide' : '')}
      style={{ '--text': size + 'px', '--split': doc.ratio + '%' } as CSSProperties}
    >
      <div ref={panes} className="panes">
        {developer && (
          <>
            <SourceEditor
              doc={doc}
              value={doc.rawContent}
              onReady={(e) => {
                source.current = e
              }}
              onScroll={fromSource}
            />
            <div
              role="separator"
              aria-label="調整分欄"
              aria-valuemin={24}
              aria-valuemax={73}
              aria-valuenow={Math.round(doc.ratio)}
              aria-orientation={innerWidth <= 700 ? 'horizontal' : 'vertical'}
              tabIndex={0}
              className="divider"
              onKeyDown={(e) => {
                const direction = innerWidth <= 700 ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
                if (direction.includes(e.key)) {
                  e.preventDefault()
                  ratio(doc.ratio + (e.key === direction[0] ? -2 : 2))
                }
              }}
              onPointerDown={(e) => {
                drag.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onLostPointerCapture={() => {
                drag.current = false
              }}
              onPointerMove={(e) => {
                if (drag.current) {
                  const r = panes.current!.getBoundingClientRect()
                  ratio(
                    innerWidth <= 700
                      ? (100 * (e.clientY - r.top)) / r.height
                      : (100 * (e.clientX - r.left)) / r.width,
                  )
                }
              }}
            />
          </>
        )}
        <div className="readingColumn">
          <main
            ref={reader}
            className="reader"
            onScroll={onScroll}
            onWheel={() => {
              if (busy('source')) prevent('reader')
            }}
          >
            <article>
              {doc.review.sender && doc.headings[0]?.depth !== 1 && (
                <div className="meta viewOnly">
                  <Byline doc={doc} />
                </div>
              )}
              {doc.blocks.map((b) => (
                <BlockWrapper key={b.id} block={b} doc={doc} link={link} show={show} />
              ))}
              {!doc.blocks.length && (
                <div className="empty">
                  {doc.parseStatus === 'parsing' ? (
                    <LoaderCircle className="spin" />
                  ) : doc.parseStatus === 'error' ? (
                    '暫時無法解析，請在開發模式檢查源碼'
                  ) : developer ? (
                    '在源碼區輸入或粘貼 Markdown'
                  ) : (
                    '文檔為空，可切換到開發模式輸入內容'
                  )}
                </div>
              )}
            </article>
          </main>
        </div>
        {search && <Search root={reader.current} close={closeSearch} />}
      </div>
      {doc.drawer && <AssetDrawer doc={doc} jump={jump} show={show} />}
      {asset && <Viewer asset={asset} doc={doc} jump={jump} close={() => show(undefined)} />}
    </div>
  )
}
