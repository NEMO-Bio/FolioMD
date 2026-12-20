import { patchProse } from '../../core/patch/patchProse'
import { FormulaButtons } from '../visual/Visualize'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bold, Code, Italic, Link2, Info, Lightbulb, TriangleAlert } from 'lucide-react'
import type { BlockProps } from '../../core/plugins/registry'
import { followWiki } from '../../store/local'
import { resolveAsset } from '../../store/workspace'
import { Icon } from '../controls'

function markdown(n: Node, level = 0): string {
  if (n.nodeType === 3)
    return (n.textContent || '').replace(/\u00a0/g, ' ').replace(/([\\*\[\]`<>])/g, '\\$1')
  if (!(n instanceof HTMLElement)) return ''
  const tag = n.tagName
  if (tag === 'CODE') {
    const s = n.textContent || '',
      f = '`'.repeat(Math.max(0, ...Array.from(s.matchAll(/`+/g), (m) => m[0].length)) + 1)
    return f + s + f
  }
  if (tag === 'BR') return '  \n'
  if (tag === 'UL' || tag === 'OL') {
    let idx = Number(n.getAttribute('start') || 1)
    return (
      (level ? '\n' : '') +
      Array.from(n.children)
        .map(
          (li) =>
            '    '.repeat(level) + (tag === 'OL' ? idx++ + '. ' : '- ') + markdown(li, level + 1).trim(),
        )
        .join('\n')
    )
  }
  const s = Array.from(n.childNodes)
    .map((v) => markdown(v, level))
    .join('')
  if (/^H[1-6]$/.test(tag)) return '#'.repeat(Number(tag[1])) + ' ' + s
  if (tag === 'P') return s + '\n\n'
  if (tag === 'DIV') return s + '\n'
  if (tag === 'BLOCKQUOTE')
    return s
      .trimEnd()
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n')
  if (tag === 'A') return '[' + s + '](' + (n.getAttribute('href') || '').replaceAll(')', '%29') + ')'
  if (tag === 'B' || tag === 'STRONG') return '**' + s + '**'
  if (tag === 'I' || tag === 'EM') return '*' + s + '*'
  if (tag === 'DEL' || tag === 'S') return '~~' + s + '~~'
  return s
}
export function ProseBlock({ block: b, doc, editing, finish, show }: BlockProps) {
  const ref = useRef<HTMLDivElement>(null),
    original = useRef(''),
    tools = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number }>()
  const call = b.callout
  const symbol = call === 'NOTE' ? <Info /> : call === 'TIP' ? <Lightbulb /> : <TriangleAlert />
  useLayoutEffect(() => {
    const el = ref.current!
    if (!editing) el.innerHTML = b.html || ''
    el.querySelectorAll<HTMLAnchorElement>('a[href^="#folio-wiki="]').forEach((a) => {
      a.onclick = (e) => {
        e.preventDefault()
        void followWiki(doc, decodeURIComponent(a.hash.slice(12)))
      }
    })
    el.querySelectorAll('img').forEach((img) => {
      const src = img.dataset.src || '',
        url = resolveAsset(doc, src)
      if (url) img.src = url
      img.onclick = () => {
        const f = doc.figures.find((f) => f.src === src && f.blockId === b.id)
        if (f) show(f)
      }
    })
    if (editing) {
      original.current = el.innerHTML
      el.focus({ preventScroll: true })
    } else {
      original.current = ''
      setPos(undefined)
    }
  }, [b, editing])
  useEffect(() => {
    if (!editing) return
    const listener = () => {
      const sel = window.getSelection()
      if (!sel?.rangeCount || sel.isCollapsed || !ref.current?.contains(sel.anchorNode)) {
        setPos(undefined)
        return
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect()
      setPos({
        top: Math.max(5, rect.top - 45),
        left: Math.max(5, Math.min(innerWidth - 160, rect.left + rect.width / 2 - 75)),
      })
    }
    document.addEventListener('selectionchange', listener)
    return () => document.removeEventListener('selectionchange', listener)
  }, [editing])
  function commit() {
    const el = ref.current!
    if (original.current === el.innerHTML) return finish()
    const patched = patchProse(b, original.current, el)
    if (patched !== undefined) return finish(patched)
    let raw = markdown(el).trimEnd()
    if (b.depth && !raw.startsWith('#'.repeat(b.depth) + ' ')) raw = '#'.repeat(b.depth) + ' ' + raw
    if (call) raw = '> [!' + call + ']\n' + raw
    finish(raw)
  }
  function format(cmd: string) {
    if (cmd === 'code') {
      const sel = window.getSelection()
      if (!sel?.rangeCount) return
      const r = sel.getRangeAt(0),
        el = document.createElement('code')
      el.textContent = r.toString()
      r.deleteContents()
      r.insertNode(el)
      sel.removeAllRanges()
    } else if (cmd === 'link') {
      const url = prompt('鏈接地址', 'https://')
      if (url && /^(https?:\/\/|mailto:|#)/i.test(url)) document.execCommand('createLink', false, url)
    } else document.execCommand(cmd)
  }
  return (
    <div className={call ? 'callout ' + call : ''}>
      {call && (
        <div className="callname">
          {symbol}
          {{ NOTE: '提示', TIP: '技巧', WARNING: '警告', CAUTION: '注意', IMPORTANT: '重要' }[call]}
        </div>
      )}
      <div
        className="prose"
        ref={ref}
        contentEditable={editing}
        suppressContentEditableWarning
        onBlur={() => editing && commit()}
        onPaste={(e) => {
          if (editing) {
            e.preventDefault()
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
          }
        }}
        onDrop={(e) => {
          if (editing) e.preventDefault()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finish()
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            commit()
          }
        }}
      />
      {!editing && b.html?.includes('katex') && <FormulaButtons block={b} />}
      {editing && pos && (
        <div className="bubble" style={pos} ref={tools} onMouseDown={(e) => e.preventDefault()}>
          <Icon label="加粗" onClick={() => format('bold')}>
            <Bold />
          </Icon>
          <Icon label="斜體" onClick={() => format('italic')}>
            <Italic />
          </Icon>
          <Icon label="行內代碼" onClick={() => format('code')}>
            <Code />
          </Icon>
          <Icon label="鏈接" onClick={() => format('link')}>
            <Link2 />
          </Icon>
        </div>
      )}
    </div>
  )
}
