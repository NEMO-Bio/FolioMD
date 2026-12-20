import { useLayoutEffect } from 'react'
import { Byline, MarginTools } from '../review/Review'
import { annotate } from '../../store/reviews'
import { memo, useRef, useState } from 'react'
import { CalendarDays, Clock3, TextAlignStart, Check, X } from 'lucide-react'
import SourceEditor from '../editor/SourceEditor'
import { BlockRendererRegistry, type PanelProps } from '../../core/plugins/registry'
import { Icon } from '../controls'
import type { DocumentBlock } from '../../types/document'
import { patch, update } from '../../store/workspace'
type Props = Omit<PanelProps, 'jump'> & {
  block: DocumentBlock
  link: (b: DocumentBlock, scroll: boolean) => void
}
function Block({ doc, block: b, link, show }: Props) {
  const [editingBlock, toggle] = useState(false),
    draft = useRef(''),
    ref = useRef<HTMLElement>(null),
    [height, setHeight] = useState(0)
  const editable = doc.mode === 'dev'
  const editing = editable && editingBlock
  if (!editable && editingBlock) toggle(false)
  const Renderer = BlockRendererRegistry.get(b.type)
  const type = b.type,
    first = b.depth === 1 && doc.headings[0]?.blockId === b.id
  const date =
    (first && doc.rawContent.slice(0, 1000).match(/^date:\s*['"]?(\d{4}-\d\d?-\d\d?)/m)?.[1]) || doc.date
  const rawEditor =
    ['math', 'code', 'figure'].includes(type) ||
    !!b.html?.match(/katex|<input|<img/) ||
    /<\/?[a-zA-Z][^>]*>/.test(b.rawMarkdown) ||
    /\]\[|\[\[|(?:^|\n)\s*(?:\[\^|%%)/.test(b.rawMarkdown)
  function edit() {
    if (!editable || editing || doc.parseStatus !== 'ready' || type === 'thematicBreak') return
    draft.current = b.rawMarkdown

    setHeight(ref.current?.offsetHeight || 0)
    toggle(true)
  }
  useLayoutEffect(() => {
    if (!editable || doc.editTarget !== b.id) return
    update(doc.id, { editTarget: undefined })
    edit()
    requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ block: 'center' })
      link(b, true)
    })
  }, [doc.editTarget, editable])
  function finish(s?: string) {
    if (s !== undefined && !patch(doc.id, b, s)) return
    toggle(false)
  }
  if (!Renderer)
    return (type === 'html' && b.rawMarkdown.trim().startsWith('<!--')) ||
      type === 'frontmatter' ||
      b.astNode.type === 'definition' ? null : (
      <pre id={b.id} data-block={b.id} className="raw">
        {b.rawMarkdown}
      </pre>
    )
  return (
    <section
      id={b.id}
      ref={ref}
      data-block={b.id}
      data-editing={editing || undefined}
      className={
        'block ' +
        type +
        (b.depth ? ' h' + b.depth : '') +
        (first ? ' titleBlock' : '') +
        (editing ? ' editing' : '')
      }
      data-annotated={
        doc.review.notes.some((n) => n.blockId === b.id) || doc.review.draft?.blockId === b.id || undefined
      }
      onContextMenu={(e) => {
        const td = (e.target as Element).closest<HTMLElement>('td[data-row]')
        if (!td || editing) return
        e.preventDefault()
        annotate(doc, b, undefined, { row: Number(td.dataset.row), col: Number(td.dataset.col) })
      }}
      onMouseEnter={() => link(b, false)}
      onClick={() => link(b, true)}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest('button,a,.miniEditor,[role="button"]')) edit()
      }}
    >
      {first && (
        <div className="meta">
          <Byline doc={doc} />
          {date && (
            <span>
              <CalendarDays />
              {date}
            </span>
          )}
          <span>
            <TextAlignStart />
            {doc.words.toLocaleString('en-US')} 字
          </span>
          <span>
            <Clock3 />約 {Math.max(1, Math.ceil(doc.words / 340))} 分鐘閱讀
          </span>
          {doc.mode === 'read' && (
            <>
              {!!doc.figures.length && (
                <button title="查看文中插圖" onClick={() => update(doc.id, { drawer: 'figures' })}>
                  {doc.figures.length} 張圖
                </button>
              )}
              {!!doc.tables.length && (
                <button title="查看文中表格" onClick={() => update(doc.id, { drawer: 'tables' })}>
                  {doc.tables.length} 張表
                </button>
              )}
            </>
          )}
          {editable && <span>{doc.blocks.filter((b) => b.type === 'code').length} 段代碼</span>}
        </div>
      )}
      {editing && rawEditor ? (
        <div
          className="rawEdit"
          style={{ height: Math.max(115, height) }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) finish(draft.current)
          }}
          onKeyDownCapture={(e) => {
            if (e.key === 'Escape') finish()
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              e.stopPropagation()
              finish(draft.current)
            }
          }}
        >
          <SourceEditor
            value={draft.current}
            onEdit={(s) => {
              draft.current = s
            }}
          />
          <div className="editActions" onMouseDown={(e) => e.preventDefault()}>
            <Icon label="取消" onClick={() => finish()}>
              <X />
            </Icon>
            <Icon label="完成修改" onClick={() => finish(draft.current)}>
              <Check />
            </Icon>
          </div>
        </div>
      ) : (
        <Renderer {...{ block: b, doc, edit, editing, finish, show }} />
      )}
      {!editing && type !== 'thematicBreak' && <MarginTools doc={doc} b={b} edit={edit} />}
    </section>
  )
}

// Reading progress and other tabs change frequently. Only paint changed blocks.
export const BlockWrapper = memo(
  Block,
  (a, b) =>
    a.block === b.block &&
    a.doc.parseStatus === b.doc.parseStatus &&
    a.doc.date === b.doc.date &&
    a.doc.review.notes === b.doc.review.notes &&
    a.doc.review.draft?.blockId === b.doc.review.draft?.blockId &&
    a.doc.review.sender === b.doc.review.sender &&
    a.doc.editTarget === b.doc.editTarget &&
    a.doc.mode === b.doc.mode,
)
