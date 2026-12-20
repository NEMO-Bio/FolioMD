import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Columns2, Copy, X } from 'lucide-react'
import { papers, roles, tones, variables, type Paper } from '../../core/papers'
import { get, set, useStore, notify } from '../../store/workspace'
import PaperMotif from './PaperMotif'
import './paper.css'

export function usePaper() {
  const { trial, dark, lightPaper, darkPaper } = useStore()
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = (trial?.dark ?? dark) ? 'dark' : 'light'
    root.dataset.paperLight = (trial && !trial.dark ? trial : lightPaper).id
    root.dataset.paperDark = (trial?.dark ? trial : darkPaper).id
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim()
  }, [trial, dark, lightPaper, darkPaper])
}
function choose(paper: Paper) {
  set({
    dark: paper.dark,
    trial: undefined,
    ...(paper.dark ? { darkPaper: paper } : { lightPaper: paper }),
  })
  try {
    const mode = paper.dark ? 'dark' : 'light'
    localStorage.setItem('folio:paper:' + mode, paper.id)
  } catch {
    notify('已換色，瀏覽器未能記住本次選擇')
  }
}
function Leaf({ paper: p, active, select }: { paper: Paper; active: boolean; select: () => void }) {
  const index = papers.indexOf(p)
  return (
    <button
      className={'paperLeaf' + (index >= 6 ? ' classicLeaf' : '')}
      type="button"
      aria-label={p.name}
      aria-pressed={active}
      data-paper={p.id}
      style={{ ...variables(p), '--horizon': index * 20 + '%' } as CSSProperties}
      onClick={select}
    >
      <span className="motifField" title={p.motif}>
        <PaperMotif id={p.id} />
      </span>
      <span className="paperCaption">
        <span className="paperLegend">
          <span>{p.use}</span>
          <b lang="zh-Hant">{p.stamp}</b>
        </span>
        <span className="paperName">{p.name}</span>
      </span>
      {index < 6 && <span className="paperHills" />}
      <span className="paperTones">
        {tones.map((key) => (
          <span className="paperTone" key={key} title={roles[key] + ' ' + p.colors[key]}>
            <i style={{ background: p.colors[key] }} />
            <span>{roles[key]}</span>
            <code>{p.colors[key]}</code>
          </span>
        ))}
      </span>
      {active && (
        <span className="paperChosen" aria-hidden="true">
          <Check />
        </span>
      )}
    </button>
  )
}

// Match the document's scroll range while the dialog keeps editing controls inert.
// Native scrolling also handles trackpad momentum and touch gestures.
function TrialScroll() {
  const spacer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const reader = document.querySelector<HTMLElement>('.workarea .reader')
    const track = spacer.current!
    const curtain = track.parentElement!
    if (!reader) return
    const fit = () => {
      track.style.height = 'calc(100% + ' + (reader.scrollHeight - reader.clientHeight) + 'px)'
      curtain.scrollTop = reader.scrollTop
    }
    const sync = () => {
      reader.scrollTop = curtain.scrollTop
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(reader)
    observer.observe(reader.querySelector('article') || reader)
    curtain.addEventListener('scroll', sync)
    return () => {
      observer.disconnect()
      curtain.removeEventListener('scroll', sync)
    }
  }, [])
  return <div ref={spacer} />
}

function TrialSwatches({ paper }: { paper: Paper }) {
  const [message, say] = useState('')
  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      say('已複製' + label)
    } catch {
      say('請允許寫入剪貼板')
    }
  }
  const colors = { ...roles, seal: '印底' }
  const css = Object.entries(variables(paper))
    .map(([k, v]) => '  ' + k + ': ' + v + ';')
    .join('\n')
  return (
    <div className="trialSwatches">
      <div className="swatchHeading">
        <span aria-live="polite">{message || paper.motif + ' · 點色塊複製'}</span>
        <button onClick={() => copy(':root {\n' + css + '\n}', '整套配色')}>
          <Copy />
          複製 CSS
        </button>
      </div>
      <div className="swatchList">
        {Object.entries(colors).map(([key, role]) => {
          const hex = paper.colors[key as keyof typeof colors]
          return (
            <button key={key} onClick={() => copy(hex, role + ' ' + hex)}>
              <i style={{ background: hex }} />
              <span>{role}</span>
              <code>{hex}</code>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function PaperPicker() {
  const { lightPaper, darkPaper, dark, trial } = useStore()
  const active = dark ? darkPaper : lightPaper
  const [open, toggle] = useState(false)
  const [candidate, select] = useState<Paper>()
  const [details, showDetails] = useState(false)
  const curtain = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const shown = trial || active
  const comparing = candidate !== undefined && !trial
  function view(paper?: Paper) {
    if (!candidate && paper) scroll.current = dialog.current?.scrollTop || 0
    if (!paper) showDetails(false)
    select(paper)
    set({ trial: paper })
  }
  function close() {
    showDetails(false)
    toggle(false)
    select(undefined)
    set({ trial: undefined })
    scroll.current = 0
  }
  function step(by: number) {
    if (candidate) view(papers[(papers.indexOf(candidate) + by + papers.length) % papers.length])
  }
  useLayoutEffect(() => {
    if (!open) return
    const d = dialog.current
    if (!candidate && d) d.scrollTop = scroll.current
    if (!d?.contains(document.activeElement)) d?.focus({ preventScroll: true })
  }, [open, !!candidate])
  useLayoutEffect(
    () => () => {
      if (get().trial) set({ trial: undefined })
    },
    [],
  )
  return (
    <Dialog.Root open={open} onOpenChange={(v) => (v ? toggle(true) : close())}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="paperTrigger"
          title={'紙墨色譜 · ' + shown.name}
          aria-label="紙墨色譜"
        >
          <PaperMotif id={shown.id} />
          <span>{shown.name}</span>
          <ChevronDown />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay ref={curtain} className={candidate ? 'paperCurtain trialCurtain' : 'paperCurtain'}>
          {candidate && <TrialScroll />}
        </Dialog.Overlay>
        <Dialog.Content
          className={candidate ? 'paperTrial' : 'paperAlbum'}
          aria-describedby={undefined}
          ref={dialog}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            dialog.current?.focus({ preventScroll: true })
          }}
          onEscapeKeyDown={(e) => {
            if (details) {
              e.preventDefault()
              showDetails(false)
            }
          }}
          onKeyDown={(e) => {
            if (!candidate || e.altKey || e.metaKey || e.ctrlKey) return
            if (e.key === 'PageDown' || e.key === 'PageUp') {
              e.preventDefault()
              curtain.current?.scrollBy(0, (e.key === 'PageDown' ? 1 : -1) * innerHeight * 0.65)
            }
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault()
              step(e.key === 'ArrowRight' ? 1 : -1)
            }
          }}
        >
          {!candidate ? (
            <>
              <div className="albumTitle">
                <i className="seal" />
                <Dialog.Title>紙墨色譜</Dialog.Title>

                <div className="grow" />
                <span className="albumHint">擇一色，試閱此卷</span>
                <button className="icon" onClick={close} aria-label="關閉色譜">
                  <X />
                </button>
              </div>
              <div className="paperBook">
                <div className="paintedSet">
                  {papers.slice(0, 6).map((p) => (
                    <Leaf key={p.id} paper={p} active={active === p} select={() => view(p)} />
                  ))}
                </div>
                <div className="classicSet">
                  {papers.slice(6).map((p) => (
                    <Leaf key={p.id} paper={p} active={active === p} select={() => view(p)} />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <Dialog.Title className="visuallyHidden">配色試閱</Dialog.Title>
              <button className="toBook" onClick={() => view()}>
                <Columns2 />
                色譜
              </button>
              <div className="trialSwitch">
                <button className="icon" aria-label="上一套配色" onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <button
                  className="trialName"
                  aria-live="polite"
                  aria-label={shown.name + '色值'}
                  title="查看與複製色值"
                  aria-expanded={details}
                  onClick={() => showDetails(!details)}
                >
                  <PaperMotif id={shown.id} />
                  {shown.name}
                  <ChevronDown />
                </button>
                {details && <TrialSwatches key={shown.id} paper={shown} />}
                <button className="icon" aria-label="下一套配色" onClick={() => step(1)}>
                  <ChevronRight />
                </button>
              </div>
              <span className="trialRule" />
              <button
                disabled={candidate === active}
                className="comparePaper"
                aria-pressed={comparing}
                onClick={() => set({ trial: comparing ? candidate : undefined })}
              >
                {comparing ? '返回試色' : '對照原色'}
              </button>
              <button className="cancelPaper" onClick={close}>
                取消
              </button>
              <button
                className="usePaper"
                disabled={comparing}
                onClick={() => {
                  choose(candidate)
                  close()
                }}
              >
                <Check />
                應用配色
              </button>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
