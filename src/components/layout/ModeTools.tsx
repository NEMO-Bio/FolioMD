import { useMemo, useState, useEffect } from 'react'
import {
  BookOpen,
  SquareTerminal,
  Braces,
  ChevronDown,
  Highlighter,
  X,
  Undo2,
  Redo2,
  Eraser,
  Check,
} from 'lucide-react'
import type { TabDocument as Doc, ReadingMark, Mode } from '../../types/document'
import { Menu, Item, Icon } from '../controls'
import { update, travel, get, set, current, useStore } from '../../store/workspace'
import {
  colors,
  changeMarks,
  locateMark,
  intersects,
  selectedParts,
  paintParts,
} from '../../core/readingMarks'

function switchMode(doc: Doc, mode: Mode) {
  if (mode === doc.mode) return
  const drawer = mode === 'read' && innerWidth >= 1024 ? (doc.readingDrawer ?? 'outline') : ''
  update(doc.id, { mode, drawer, readingDrawer: mode === 'dev' ? doc.drawer : doc.readingDrawer })
}
const inks = Object.keys(colors) as ReadingMark['color'][]
function Pen({ doc }: { doc: Doc }) {
  const [enabled, enable] = useState(false)
  const color = useStore((s) => s.penColor)
  const choose = (ink: ReadingMark['color']) => {
    set({ penColor: ink })
    enable(true)
  }
  // Read the completed DOM Range before focus leaves the page. Never paint a
  // stale selection from a different tab or a selection inside the controls.
  function paint() {
    const active = current()
    const selection = getSelection()
    if (
      !active ||
      active.mode !== 'read' ||
      active.parseStatus !== 'ready' ||
      !selection?.rangeCount ||
      selection.isCollapsed
    )
      return false
    const parts = selectedParts(selection.getRangeAt(0))
    if (!parts.length) return false
    paintParts(active, parts, get().penColor)
    selection.removeAllRanges()
    return true
  }
  useEffect(() => {
    if (!enabled) return
    let pointer: number | undefined
    function begin(e: PointerEvent) {
      pointer = e.button === 0 && (e.target as Element).closest('article .prose') ? e.pointerId : undefined
    }
    function end(e: PointerEvent) {
      if (e.pointerId === pointer) paint()
      pointer = undefined
    }
    function cancel() {
      pointer = undefined
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        cancel()
        enable(false)
      }
    }
    document.addEventListener('pointerdown', begin, true)
    document.addEventListener('pointerup', end, true)
    document.addEventListener('pointercancel', cancel, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', begin, true)
      document.removeEventListener('pointerup', end, true)
      document.removeEventListener('pointercancel', cancel, true)
      document.removeEventListener('keydown', key)
    }
  }, [enabled])
  return (
    <>
      <div className="penControl" data-ink={color} data-active={enabled || undefined}>
        <button
          className="tool markToggle"
          aria-label="標記"
          aria-pressed={enabled}
          title={enabled ? '停止連續標記 (Esc)' : '開啓連續標記'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (!paint()) enable(!enabled)
          }}
        >
          <Highlighter />
          <span>標記</span>
        </button>
        <Menu
          align="start"
          trigger={
            <button className="penMenu" aria-label="標記顏色與列表" title="標記顏色與列表">
              {!!doc.marks.length && <small>{doc.marks.length}</small>}
              <ChevronDown />
            </button>
          }
        >
          <div className="penColors" role="group" aria-label="標記顏色">
            {inks.map((ink) => (
              <Item key={ink} aria-label={colors[ink] + '標記筆'} onSelect={() => choose(ink)}>
                <i data-mark={ink}>{color === ink && <Check />}</i>
              </Item>
            ))}
          </div>
          {!!doc.marks.length && <hr />}
          {doc.marks.map((mark) => {
            const text = mark.parts.map((p) => p.text).join(' ')
            return (
              <div key={mark.id} className="markRow">
                <Item className="markJump" title={text} onSelect={() => locateMark(mark)}>
                  <i data-mark={mark.color} />
                  <span>{text}</span>
                </Item>
                <Item
                  className="markDelete"
                  aria-label="刪除標記"
                  title="刪除標記"
                  onSelect={() =>
                    changeMarks(
                      doc,
                      doc.marks.filter((m) => m.id !== mark.id),
                    )
                  }
                >
                  <X />
                </Item>
              </div>
            )
          })}
        </Menu>
      </div>
      {enabled && (
        <div className="penColors inlineColors" role="group" aria-label="連續標記顏色">
          {inks.map((ink) => (
            <button
              key={ink}
              aria-label={colors[ink] + '標記筆'}
              title={colors[ink] + '標記筆'}
              aria-pressed={color === ink}
              onClick={() => choose(ink)}
            >
              <i data-mark={ink}>{color === ink && <Check />}</i>
            </button>
          ))}
        </div>
      )}
    </>
  )
}

function DeveloperTools({ doc }: { doc: Doc }) {
  const code = useMemo(() => doc.blocks.filter((b) => b.type === 'code'), [doc.blocks])
  const lines = useMemo(() => doc.rawContent.split(/\r\n?|\n/).length, [doc.rawContent])
  return (
    <>
      <Icon label="撤銷 (⌘Z)" disabled={!doc.history.length} onClick={() => travel()}>
        <Undo2 />
      </Icon>
      <Icon label="重做 (⌘⇧Z)" disabled={!doc.future.length} onClick={() => travel(true)}>
        <Redo2 />
      </Icon>
      {!!code.length && (
        <Menu
          align="start"
          trigger={
            <button className="tool codeJump" aria-label="定位代碼" title="定位代碼">
              <Braces />
              <span>定位代碼</span>
              <ChevronDown />
            </button>
          }
        >
          {code.map((b, i) => (
            <Item
              key={b.id}
              onSelect={() => {
                if (innerWidth < 1024) update(doc.id, { drawer: '' })
                document.getElementById(b.id)?.scrollIntoView({ block: 'start' })
              }}
            >
              {i + 1}. {b.meta || b.lang}
              <small>L{b.position.startLine}</small>
            </Item>
          ))}
        </Menu>
      )}
      <span className="devStats">
        {doc.words.toLocaleString()} 字 · {code.length} 段代碼 · {lines} 行
      </span>
    </>
  )
}
export function ModeTools({ doc }: { doc: Doc }) {
  return (
    <>
      <div className="segmented" role="group" aria-label="工作模式">
        <button
          aria-pressed={doc.mode === 'read'}
          onClick={() => switchMode(doc, 'read')}
          title="只讀瀏覽和標記"
        >
          <BookOpen />
          閱讀
        </button>
        <button
          aria-pressed={doc.mode === 'dev'}
          onClick={() => switchMode(doc, 'dev')}
          title="編輯源碼與同步預覽"
        >
          <SquareTerminal />
          開發
        </button>
      </div>
      <span className="rule" />
      {doc.mode === 'read' ? <Pen key={doc.id} doc={doc} /> : <DeveloperTools doc={doc} />}
    </>
  )
}
export function MarkPalette({
  doc,
  parts,
  clear,
}: {
  doc: Doc
  parts: ReadingMark['parts']
  clear: () => void
}) {
  const overlaps = doc.marks.some((m) => intersects(m, parts))
  function apply(color?: ReadingMark['color']) {
    if (color) set({ penColor: color })
    paintParts(doc, parts, color)
    clear()
    window.getSelection()?.removeAllRanges()
  }
  return (
    <>
      {inks.map((color) => (
        <button
          key={color}
          className="swatch"
          aria-label={colors[color] + '標記'}
          title={colors[color] + '標記'}
          onClick={() => apply(color)}
        >
          <i data-mark={color} />
        </button>
      ))}
      {overlaps && (
        <button title="清除選中標記" aria-label="清除選中標記" onClick={() => apply()}>
          <Eraser />
        </button>
      )}
    </>
  )
}
