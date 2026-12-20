import { useLayoutEffect, useRef } from 'react'
import {
  EditorView,
  Decoration,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightSpecialChars,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { EditorState, StateEffect, StateField } from '@codemirror/state'
import { markdown } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import {
  syntaxHighlighting,
  HighlightStyle,
  foldGutter,
  foldKeymap,
  bracketMatching,
} from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { editSource, toLF } from '../../core/patch/applyBlockPatch'
import { replace, update } from '../../store/workspace'
import type { TabDocument } from '../../types/document'
const syntax = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--primary)', fontWeight: '700' },
  { tag: [tags.url, tags.link], color: 'var(--primary)', textDecoration: 'underline' },
  { tag: [tags.processingInstruction, tags.meta, tags.comment, tags.quote], color: 'var(--mute)' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.keyword, tags.operator, tags.special(tags.variableName)], color: 'var(--syntax-keyword)' },
  { tag: [tags.bool, tags.number, tags.atom, tags.constant(tags.name)], color: 'var(--syntax-number)' },
  { tag: [tags.string, tags.regexp, tags.monospace], color: 'var(--syntax-string)' },
  {
    tag: [tags.function(tags.variableName), tags.typeName, tags.tagName, tags.propertyName],
    color: 'var(--primary)',
  },
  { tag: tags.invalid, color: 'var(--seal)' },
])
const mark = StateEffect.define<[number, number]>()
const lines = StateField.define({
  create() {
    return Decoration.none
  },
  update(old, tx) {
    const range = tx.effects.find((effect) => effect.is(mark))?.value
    if (!range) return tx.docChanged ? Decoration.none : old
    const set = []
    for (let i = range[0]; i <= Math.min(range[1], tx.newDoc.lines); i++) {
      set.push(Decoration.line({ class: 'linked-line' }).range(tx.newDoc.line(i).from))
    }
    return Decoration.set(set)
  },
  provide: (f) => EditorView.decorations.from(f),
})
export function highlight(view: EditorView, start: number, end: number, scroll = true) {
  const line = view.state.doc.line(Math.min(start, view.state.doc.lines))
  const effects: StateEffect<unknown>[] = [mark.of([start, end])]
  if (scroll) effects.push(EditorView.scrollIntoView(line.from, { y: 'nearest', yMargin: 75 }))
  view.dispatch({ effects })
}
function sync(view: EditorView, raw: string) {
  const value = toLF(raw),
    old = view.state.doc.toString()
  if (value === old) return
  let i = 0,
    j = 0
  while (old[i] === value[i]) i++
  while (j < Math.min(value.length, old.length) - i && old.at(-1 - j) === value.at(-1 - j)) j++
  view.dispatch({ changes: { from: i, to: old.length - j, insert: value.slice(i, value.length - j) } })
}
interface Props {
  doc?: TabDocument
  value: string
  onEdit?: (value: string) => void
  onReady?: (view: EditorView | null) => void
  onScroll?: (line: number, ratio: number) => void
}
export default function SourceEditor(props: Props) {
  const parent = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null),
    latest = useRef(props)
  const raw = useRef(props.value),
    syncing = useRef(false)
  latest.current = props
  useLayoutEffect(() => {
    const { doc, value } = latest.current
    const editor = new EditorView({
      parent: parent.current!,
      state: EditorState.create({
        doc: toLF(value),
        selection: { anchor: Math.min(doc?.sourceCursor ?? 0, toLF(value).length) },
        extensions: [
          lineNumbers(),
          foldGutter(),
          highlightSpecialChars(),
          bracketMatching(),
          highlightActiveLine(),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': doc ? 'Markdown 源碼' : '編輯區塊',
            spellcheck: 'false',
          }),
          syntaxHighlighting(syntax),
          markdown({ codeLanguages: languages }),
          lines,
          doc ? [] : history(),
          keymap.of([...(doc ? [] : historyKeymap), indentWithTab, ...defaultKeymap, ...foldKeymap]),
          EditorView.updateListener.of((u) => {
            if (syncing.current || !u.docChanged) return
            const changes: { from: number; to: number; insert: string }[] = []
            u.changes.iterChanges((from, to, _a, _b, text) =>
              changes.push({ from, to, insert: text.toString() }),
            )
            raw.current = editSource(raw.current, changes)
            if (doc) replace(doc.id, raw.current, 'typing')
            else latest.current.onEdit?.(raw.current)
          }),
          EditorView.domEventHandlers({
            scroll: (_, v) => {
              const scroller = v.scrollDOM
              const block = v.lineBlockAtHeight(scroller.scrollTop + 10)
              latest.current.onScroll?.(
                v.state.doc.lineAt(block.from).number,
                scroller.scrollTop / Math.max(1, scroller.scrollHeight - scroller.clientHeight),
              )
            },
          }),
        ],
      }),
    })
    view.current = editor
    latest.current.onReady?.(editor)
    if (doc?.sourceScroll) editor.scrollDOM.scrollTop = doc.sourceScroll
    if (!doc || !value) editor.focus()
    return () => {
      if (doc)
        update(doc.id, {
          sourceCursor: editor.state.selection.main.head,
          sourceScroll: editor.scrollDOM.scrollTop,
        })
      latest.current.onReady?.(null)
      view.current = null
      editor.destroy()
    }
  }, [])
  useLayoutEffect(() => {
    if (view.current && props.doc) {
      syncing.current = true
      sync(view.current, props.value)
      raw.current = props.value
      syncing.current = false
    }
  }, [props.value])
  return <div ref={parent} className={props.doc ? 'source' : 'miniEditor'} />
}
