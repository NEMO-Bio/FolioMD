import { ShareButton } from './ShareButton'
import { useRef, useState, useEffect } from 'react'
import { ImageOff, Maximize2 } from 'lucide-react'
import type { BlockProps } from '../../core/plugins/registry'
import type { ExtractedFigure as Figure, TabDocument } from '../../types/document'
import { patch, resolveAsset } from '../../store/workspace'
const cache = new Map<string, Promise<string>>()
async function diagram(code: string) {
  const mermaid = (await import('mermaid')).default
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: {
      background: '#faf8f2',
      primaryColor: '#ede9df',
      primaryTextColor: '#1f1e1c',
      primaryBorderColor: '#2e5955',
      lineColor: '#6e6a61',
      secondaryColor: '#e3ece4',
      tertiaryColor: '#f6f3ec',
      edgeLabelBackground: '#faf8f2',
    },
    flowchart: { htmlLabels: false },
    suppressErrorRendering: true,
  })
  const { svg } = await mermaid.render('graph' + crypto.randomUUID().replaceAll('-', ''), code)
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
export function usePicture(doc: TabDocument, f: Figure) {
  const [image, set] = useState(''),
    [error, fail] = useState(false)
  useEffect(() => {
    fail(false)
    set('')
    if (f.diagram === undefined) return
    const code = f.diagram
    let stale = false
    if (!cache.has(code)) {
      if (cache.size >= 50) cache.delete(cache.keys().next().value!)
      cache.set(code, diagram(code))
    }
    cache
      .get(code)!
      .then((s) => {
        if (!stale) set(s)
      })
      .catch(() => {
        if (!stale) fail(true)
      })
    return () => {
      stale = true
    }
  }, [f.diagram, f.src])
  const src = f.diagram === undefined ? resolveAsset(doc, f.src) : image
  return { src, error: error || (!src && f.diagram === undefined), fail }
}
export function Picture({ doc, f }: { doc: TabDocument; f: Figure }) {
  const { src, error, fail } = usePicture(doc, f)
  if (error)
    return (
      <div className="imageError">
        <ImageOff />
        {f.diagram !== undefined
          ? 'Mermaid 語法錯誤，請編輯源碼'
          : '未找到圖片 ' + f.src + '，請導入所在文件夾'}
      </div>
    )
  if (!src) return <div className="imageError">正在繪圖…</div>
  return <img src={src} draggable={false} alt={f.alt || '圖 ' + f.index} onError={() => fail(true)} />
}
export function Caption({ f }: { f: Figure }) {
  const match = f.caption.match(/^((?:附?[图圖]|Figure|Fig\.?|Scheme|Chart)\s*\d+)[\s.:：—|｜-]+/i)
  return (
    <>
      <b>{match?.[1] || '圖 ' + f.index}</b>
      {f.caption.slice(match?.[0].length || 0)}
    </>
  )
}
function CaptionField({ doc, block, f }: Pick<BlockProps, 'doc' | 'block'> & { f: Figure }) {
  const [writing, start] = useState(false)
  const cancel = useRef(false)
  if (!writing)
    return (
      <button
        onClick={() => {
          cancel.current = false
          start(true)
        }}
      >
        圖 {f.index}　新增圖注
      </button>
    )
  return (
    <input
      autoFocus
      aria-label="新增圖注"
      className="captionInput"
      placeholder="輸入圖注，按 Enter 確認"
      onDoubleClick={(e) => e.stopPropagation()}
      data-editing="true"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') {
          cancel.current = true
          e.currentTarget.blur()
        }
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onBlur={(e) => {
        const text = e.target.value.trim()
        start(false)
        if (text && !cancel.current) {
          const title = '圖 ' + f.index + '　' + text
          const html = block.astNode.type === 'html' && /<\/figure>/i.test(block.rawMarkdown)
          const next = html
            ? block.rawMarkdown.replace(
                /<\/figure>/i,
                () =>
                  '<figcaption>' +
                  title.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
                  '</figcaption></figure>',
              )
            : block.rawMarkdown + '\n\n*' + title + '*'
          patch(doc.id, block, next)
        }
      }}
    />
  )
}
export function FigureBlock({ doc, block: b, show, edit }: BlockProps) {
  const list = doc.figures.filter((f) => f.blockId === b.id)
  return (
    <>
      {list.map((f) => (
        <figure key={f.id}>
          <button
            className="imageFrame"
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={() => show(f)}
            title="查看大圖"
          >
            <Picture doc={doc} f={f} />
            <span className="zoomHint">
              <Maximize2 size={16} />
            </span>
          </button>
          <ShareButton id={f.id} label="從插圖製作摘頁" />
          <figcaption onDoubleClick={doc.mode === 'dev' ? edit : undefined}>
            {f.caption || doc.mode === 'read' ? (
              <Caption f={f} />
            ) : (
              <CaptionField f={f} doc={doc} block={b} />
            )}
          </figcaption>
        </figure>
      ))}
    </>
  )
}
