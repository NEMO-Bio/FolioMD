import { ShareButton } from './ShareButton'
import { useState, useEffect } from 'react'
import { Check, Copy, WrapText, ChevronDown, ChevronUp, SquarePen } from 'lucide-react'
import type { BlockProps } from '../../core/plugins/registry'
import { copy } from '../../store/workspace'
import { Icon } from '../controls'
export function CodeBlock({ block, edit, doc }: BlockProps) {
  const code = block.data || '',
    lang = block.lang || 'text',
    count = code.split('\n').length
  const [wrap, toggle] = useState(false),
    [folded, fold] = useState(count > 35),
    [html, set] = useState(''),
    [copied, success] = useState(false)
  useEffect(() => {
    fold(count > (doc.mode === 'dev' ? 18 : 35))
  }, [doc.mode, count])
  useEffect(() => {
    let stale = false
    set('')
    import('shiki/bundle/web')
      .then(async ({ codeToHtml, bundledLanguages }) => {
        const match = lang.toLowerCase()
        const result = await codeToHtml(code, {
          lang: Object.hasOwn(bundledLanguages, match) ? match : 'text',
          themes: { light: 'github-light', dark: 'github-dark' },
        })
        if (!stale) set(result)
      })
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [code, lang])
  return (
    <div className={'codebox ' + (wrap ? 'wrap ' : '') + (folded ? 'folded' : '')}>
      <div className="boxTools" onDoubleClick={(e) => e.stopPropagation()}>
        <b>{lang}</b>
        <span className="truncate">{block.meta}</span>
        <div className="grow" />
        <ShareButton id={block.id} label="從代碼製作摘頁" />
        {doc.mode === 'dev' && (
          <Icon label="編輯代碼" onClick={edit}>
            <SquarePen />
          </Icon>
        )}
        <Icon label="自動換行" aria-pressed={wrap} onClick={() => toggle(!wrap)}>
          <WrapText />
        </Icon>
        <Icon
          label="複製代碼"
          onClick={async () => {
            success(await copy(code))
            setTimeout(() => success(false), 1800)
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Icon>
        <Icon label={folded ? '展開代碼' : '摺疊代碼'} onClick={() => fold(!folded)}>
          {folded ? <ChevronDown /> : <ChevronUp />}
        </Icon>
      </div>
      {html ? (
        <div className="codeBody" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <div className="codeBody">
          <pre>{code}</pre>
        </div>
      )}
      {folded && (
        <button className="expand" onClick={() => fold(false)}>
          <ChevronDown size={16} />
          展開全部 {count} 行
        </button>
      )}
    </div>
  )
}
