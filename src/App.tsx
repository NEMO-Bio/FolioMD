import { words as w } from './core/review'
import { PaperPicker, usePaper } from './components/paper/PaperPicker'
import { paperSheet } from './core/papers'
import { copyArticle } from './core/richCopy'
import { ReviewActions, Journal } from './components/review/Review'
import { useReview, annotate } from './store/reviews'
import { Feather } from 'lucide-react'
import { ShareContext } from './components/blocks/ShareButton'
import { Excerpt, useSelectionQuote } from './components/modals/Excerpt'
import type { SelectionQuote } from './core/share/excerpts'
import { GalleryVerticalEnd } from 'lucide-react'
import { ModeTools, MarkPalette } from './components/layout/ModeTools'
import { useReadingMarks } from './core/readingMarks'
import Tabs from './components/layout/Tabs'
import { exportHTML } from './core/export'
import { useRef, useState, useEffect, useCallback } from 'react'
import {
  Check,
  Copy,
  ChevronDown,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
  Moon,
  PanelRight,
  Plus,
  Printer,
  Save,
  Search,
  Sun,
  FileCode2,
  Minus,
  HardDrive,
  ArrowUpFromLine,
  FolderClosed,
} from 'lucide-react'
import {
  useStore,
  createBlank,
  current,
  dirty,
  travel,
  importFiles,
  set,
  get,
  update,
} from './store/workspace'
import { load, reload, save, init } from './store/local'
import { Icon, Menu, Item, Modal } from './components/controls'
import { SplitWorkbench } from './components/layout/SplitWorkbench'
import type { TabDocument } from './types/document'
function Toolbar({ doc: t, search }: { doc: TabDocument; search: () => void }) {
  const { size, wide, dark: savedDark, trial } = useStore()
  const dark = trial?.dark ?? savedDark
  function font(n: number) {
    set({ size: n })
    localStorage.textSize = n
  }
  function theme() {
    set({ dark: !dark })
  }
  return (
    <div className="toolbar">
      <ModeTools doc={t} />
      <div className="grow" />
      <Icon label="查找 (⌘F)" onClick={search}>
        <Search />
      </Icon>
      <Menu
        trigger={
          <button className="aa" title="排版設置" aria-label="排版設置">
            字
            <ChevronDown />
          </button>
        }
      >
        <div className="sizeControls">
          正文字號{' '}
          <Icon label="減小字號" disabled={size <= 14} onClick={() => font(size - 1)}>
            <Minus />
          </Icon>
          {size}
          <Icon label="增大字號" disabled={size >= 23} onClick={() => font(size + 1)}>
            <Plus />
          </Icon>
        </div>
        <hr />
        <Item onSelect={() => set({ wide: !wide })}>
          加寬正文 <span className="grow" />
          {wide && <Check />}
        </Item>
      </Menu>
      <PaperPicker />
      <Icon label={dark ? '切至日間' : '切至夜間'} onClick={theme}>
        {dark ? <Sun /> : <Moon />}
      </Icon>
      <span className="rule" />
      <Icon
        label={t.drawer ? '收起側欄' : '展開側欄'}
        aria-pressed={!!t.drawer}
        onClick={() => update(t.id, { drawer: t.drawer ? '' : 'outline' })}
      >
        <PanelRight />
      </Icon>
    </div>
  )
}
function commit() {
  const el = document.activeElement
  if (el instanceof HTMLElement && el.closest('[data-editing]')) el.blur()
}
export default function App() {
  const { notice, ready, active, tabs, files, connected, mounted } = useStore()
  usePaper()
  const [drag, setDrag] = useState(false),
    [search, find] = useState(false),
    [browse, browsing] = useState(false)
  const file = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null)
  const doc = tabs.find((t) => t.id === active)
  useReview(doc)
  useReadingMarks(doc)
  const { quote, clear } = useSelectionQuote(doc)
  const [excerpt, share] = useState<{ selection?: SelectionQuote; assetId?: string }>()
  const shareAsset = useCallback((assetId: string) => share({ assetId }), [])
  function startShare() {
    share({ selection: quote?.selection })
    clear()
    window.getSelection()?.removeAllRanges()
  }
  useEffect(() => {
    void init()
    const small = matchMedia('(max-width:1023px)')
    const hide = () => {
      if (small.matches) set({ tabs: get().tabs.map((t) => ({ ...t, drawer: '' })) })
    }
    small.addEventListener('change', hide)
    return () => small.removeEventListener('change', hide)
  }, [])
  useEffect(() => {
    document.title = (doc ? doc.title + ' · ' : '') + '冊頁'
    find(false)
  }, [active])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((!e.metaKey && !e.ctrlKey) || document.querySelector('[role=dialog]')) return
      const k = e.key.toLowerCase()
      if (k === 's') {
        e.preventDefault()
        commit()
        void save(e.shiftKey)
      }
      if (k === 'f') {
        e.preventDefault()
        find(true)
      }
      if (k === 'o') {
        e.preventDefault()
        file.current?.click()
      }
      const target = e.target as HTMLElement
      if (
        current()?.mode === 'dev' &&
        (k === 'z' || k === 'y') &&
        (target.closest('.source') || !target.closest('input,textarea,[contenteditable=true]'))
      ) {
        e.preventDefault()
        e.stopPropagation()
        travel(k === 'y' || e.shiftKey)
      }
    }
    function warn(e: BeforeUnloadEvent) {
      if (
        get().tabs.some((t) => dirty(t) || !!t.review.draft?.comment) ||
        document.querySelector('[data-editing]')
      ) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('beforeunload', warn)
    }
  }, [])
  const openFiles = (el: HTMLInputElement) => {
    if (el.files?.length) void importFiles(el.files)
    el.value = ''
  }
  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDrag(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDrag(false)
        void importFiles(e.dataTransfer.files, e.dataTransfer.items)
      }}
    >
      <input
        hidden
        type="file"
        multiple
        ref={file}
        accept=".md,.markdown,.mdown,image/*"
        onChange={(e) => openFiles(e.currentTarget)}
      />
      <input
        hidden
        type="file"
        multiple
        ref={folder}
        {...{ webkitdirectory: '' }}
        onChange={(e) => openFiles(e.currentTarget)}
      />
      <style>{paperSheet}</style>
      <header>
        <div className="brand" role="img" aria-label="冊頁">
          <i className="seal" aria-hidden="true" />
          <span>冊頁</span>
        </div>
        <Tabs />
        <div className="actions">
          <Menu
            trigger={
              <button className="open" aria-label="打開">
                <FolderOpen />
                <span>{w.open}</span>
                <ChevronDown />
              </button>
            }
          >
            <Item onSelect={() => file.current?.click()}>
              <FileText />
              打開文件 <small>⌘ O</small>
            </Item>
            <Item onSelect={() => folder.current?.click()}>
              <FolderPlus />
              打開文件夾
            </Item>
            {(files.length > 0 || mounted) && (
              <Item onSelect={() => browsing(true)}>
                <HardDrive />
                本地工作區
              </Item>
            )}
            <hr />
            <Item onSelect={createBlank}>
              <FilePlus2 />
              新建文稿
            </Item>
          </Menu>
          {doc && (
            <button
              className="clipAction"
              disabled={doc.parseStatus !== 'ready' || !doc.blocks.length}
              title="圖文摘頁"
              aria-label="圖文摘頁"
              onMouseDown={(e) => {
                if (quote) e.preventDefault()
              }}
              onClick={startShare}
            >
              <GalleryVerticalEnd />
              <span>摘頁</span>
            </button>
          )}
          <Menu
            trigger={
              <button className="export" disabled={!doc} aria-label="導出">
                <Download />
                <span>{w.archive}</span>
                <ChevronDown />
              </button>
            }
          >
            {doc?.local && (
              <Item onSelect={() => void save()}>
                <Save />
                保存至原文件 <small>⌘ S</small>
              </Item>
            )}
            <Item onSelect={() => void save(true)}>
              <Download />
              下載 Markdown
            </Item>
            <Item
              disabled={doc?.parseStatus !== 'ready' || !doc.blocks.length}
              onSelect={() => void copyArticle()}
            >
              <Copy />
              複製排版
            </Item>
            <Item onSelect={() => setTimeout(() => window.print(), 120)}>
              <Printer />
              打印 / 導出 PDF
            </Item>
            <Item
              disabled={doc?.parseStatus !== 'ready'}
              onSelect={() => doc && void exportHTML(doc.title)}
            >
              <FileCode2 />
              離線 HTML
            </Item>
            <Item
              disabled={doc?.parseStatus !== 'ready'}
              onSelect={() => doc && void exportHTML(doc.title, true)}
            >
              <FileCode2 />
              交互 HTML
            </Item>
          </Menu>
          {doc && <ReviewActions doc={doc} key={doc.id + (doc.review.reviewId || '')} />}
        </div>
      </header>
      {doc ? (
        <>
          <Toolbar doc={doc} search={() => find(!search)} />
          {doc.conflict && (
            <div className="conflict">
              磁盤文件已更新或不可用。已暫停寫回。<button onClick={() => save(true)}>下載當前副本</button>
              <button onClick={reload}>重新讀取</button>
            </div>
          )}
          <ShareContext.Provider value={shareAsset}>
            <SplitWorkbench key={doc.id} doc={doc} search={search} closeSearch={() => find(false)} />
          </ShareContext.Provider>
          <footer>
            <span className="status" data-dirty={dirty(doc) || undefined}>
              <i />
              {doc.local || doc.review.reviewId
                ? connected
                  ? doc.review.reviewId
                    ? '審閱已連接'
                    : '工作區已連接'
                  : '正在重連'
                : dirty(doc)
                  ? '尚未保存'
                  : '本地模式'}
            </span>
            <div className="grow" />
            <Journal />
            <span className="progressText">閱讀進度</span>
            <div className="track">
              <div style={{ width: doc.progress + '%' }} />
            </div>
            {doc.progress}%
          </footer>
        </>
      ) : (
        <div className="welcome">
          {ready ? (
            <>
              <i className="seal" aria-hidden="true" />
              <h1>冊頁</h1>
              <p>將 Markdown 文件或文件夾拖到這裡</p>
              <div>
                <button className="primary" onClick={() => file.current?.click()}>
                  打開文件
                </button>
                <button onClick={createBlank}>新建文稿</button>
              </div>
            </>
          ) : (
            <LoaderCircle className="spin" />
          )}
        </div>
      )}
      {drag && (
        <div className="drop">
          <ArrowUpFromLine />
          鬆開以打開文件或文件夾
        </div>
      )}
      {browse && (
        <Modal title="本地工作區" cls="files" close={() => browsing(false)}>
          {files.map((p) => (
            <button
              key={p}
              onClick={() => {
                browsing(false)
                void load(p)
              }}
            >
              <FolderClosed />
              {p}
            </button>
          ))}
        </Modal>
      )}
      {doc && excerpt && (
        <Excerpt
          doc={doc}
          assetId={excerpt.assetId}
          selection={excerpt.selection}
          close={() => share(undefined)}
        />
      )}
      {doc && quote && !excerpt && (
        <div
          className="quoteAction"
          role="toolbar"
          aria-label="選區操作"
          style={{ left: quote.x, top: quote.y }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {doc.mode === 'read' && !!quote.parts.length && (
            <MarkPalette doc={doc} parts={quote.parts} clear={clear} />
          )}
          {quote.selection && (
            <button
              className="quoteNote"
              onClick={() => {
                const b = doc.blocks.find((b) => b.id === quote.selection?.id)
                if (b) annotate(doc, b, quote.selection?.text, undefined, quote.selection)
                clear()
              }}
            >
              <Feather />
              {w.notes}
            </button>
          )}
          {quote.selection && (
            <button className="makeExcerpt" onClick={startShare}>
              <GalleryVerticalEnd />
              製作摘頁
            </button>
          )}
        </div>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  )
}
