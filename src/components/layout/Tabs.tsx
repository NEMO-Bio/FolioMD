import { Status } from '../review/Review'
import { useTabDrag } from './useTabDrag'
import { useLayoutEffect, useRef, useState, Fragment, type CSSProperties } from 'react'
import {
  Check,
  FileText,
  Plus,
  X,
  LoaderCircle,
  ChevronRight,
  ChevronDown,
  Ellipsis,
  Pencil,
  FolderOpen,
  FolderMinus,
} from 'lucide-react'
import { Icon, Menu, Item } from '../controls'
import { useStore, set, get, close, createBlank, dirty, notify } from '../../store/workspace'
import { groupColors, move, detach, ungroup, type Group } from '../../store/groups'
function change(id: string, patch: Partial<Group>) {
  set((s) => ({ groups: { ...s.groups, [id]: { ...s.groups[id], ...patch } } }))
}
function revealActive(bar: HTMLDivElement) {
  const selected = bar.querySelector<HTMLElement>('[aria-selected=true],.groupHead.current.fold')
  if (!selected) return
  const bounds = bar.getBoundingClientRect(),
    rect = selected.getBoundingClientRect()
  const first = bar.querySelector('.groupHead.current')?.getBoundingClientRect()
  const padding = Math.max(0, Math.min(14, (bar.clientWidth - rect.width) / 2))
  const left = first && rect.right - first.left + 2 * padding <= bar.clientWidth ? first.left : rect.left
  if (left < bounds.left + padding) bar.scrollLeft += Math.floor(left - bounds.left - padding)
  else if (rect.right > bounds.right - padding)
    bar.scrollLeft += Math.ceil(rect.right - bounds.right + padding)
}
function markEdges(bar: HTMLDivElement) {
  bar.toggleAttribute('data-left', bar.scrollLeft > 1)
  bar.toggleAttribute('data-right', bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 1)
}
export default function Tabs() {
  const { tabs, groups, active } = useStore(),
    bar = useRef<HTMLDivElement>(null)
  const [renaming, rename] = useState('')
  const cancel = useRef(false)
  const { motion, preview, handlers } = useTabDrag(bar)
  const activeGroup = tabs.find((t) => t.id === active)?.groupId
  const [overflow, setOverflow] = useState(false)
  const count = tabs.length
  useLayoutEffect(() => {
    const el = bar.current!
    function measure() {
      // The menu occupies space only when the strip needs scrolling.
      const toggle = el.parentElement?.querySelector<HTMLElement>('.tabPicker')
      const extra = toggle ? toggle.offsetWidth : 0
      setOverflow(el.scrollWidth > el.clientWidth + extra + 1)
      if (!motion.current) revealActive(el)
      markEdges(el)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [active, groups, count])
  function focusTab(id: string, groupId?: string) {
    if (groupId && groups[groupId]?.collapsed) change(groupId, { collapsed: false })
    set({ active: id })
  }
  function head(g: Group) {
    const members = tabs.filter((t) => t.groupId === g.id)
    const toggle = () => change(g.id, { collapsed: !g.collapsed })
    const start = () => {
      cancel.current = false
      rename(g.id)
    }
    return (
      <div
        {...handlers(g.id, g.id)}
        className={'groupHead' + (activeGroup === g.id ? ' current' : '') + (g.collapsed ? ' fold' : '')}
        style={{ '--hue': g.hue } as CSSProperties}
        onDoubleClick={(e) => {
          if (!(e.target instanceof HTMLInputElement)) start()
        }}
      >
        {renaming === g.id ? (
          <input
            aria-label="標籤組名稱"
            autoFocus
            onFocus={(e) => e.target.select()}
            defaultValue={g.name}
            maxLength={50}
            onBlur={(e) => {
              const name = e.target.value.trim()
              if (name && !cancel.current) change(g.id, { name })
              rename('')
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') cancel.current = true
              if (['Enter', 'Escape'].includes(e.key)) e.currentTarget.blur()
            }}
          />
        ) : (
          <>
            <button
              aria-expanded={!g.collapsed}
              onClick={toggle}
              className="groupLabel"
              title={preview ? undefined : g.name}
            >
              {g.collapsed ? <ChevronRight /> : <ChevronDown />}
              <span className="truncate">{g.name}</span>
              <small aria-label={members.length + ' 個文件'}>{members.length}</small>
              {g.collapsed && members.some(dirty) && <i aria-label="組內有修改" />}
            </button>
            <Menu
              align="start"
              trigger={
                <button aria-label={'管理標籤組 ' + g.name} className="groupOptions">
                  <Ellipsis />
                </button>
              }
            >
              <div className="groupPalette" role="group" aria-label="標籤組顏色">
                {groupColors.map(({ hue, label }) => (
                  <Item
                    className="groupColor"
                    key={hue}
                    style={{ '--hue': hue } as CSSProperties}
                    aria-label={label}
                    title={label}
                    onSelect={() => change(g.id, { hue })}
                  >
                    {g.hue === hue && <Check />}
                  </Item>
                ))}
              </div>
              <hr />
              <Item onSelect={start}>
                <Pencil />
                重命名
              </Item>
              <Item onSelect={toggle}>
                <FolderOpen />
                {g.collapsed ? '展開標籤組' : '收納標籤組'}
              </Item>
              <Item onSelect={() => set(ungroup(get(), g.id))}>
                <FolderMinus />
                取消分組
              </Item>
              <hr />
              {members.map((t) => (
                <Item
                  key={t.id}
                  title={t.filePath || t.title}
                  className="fileItem"
                  onSelect={() => focusTab(t.id, t.groupId)}
                >
                  <FileText />
                  <span className="truncate">{t.title}</span>
                  {active === t.id && <Check />}
                  {dirty(t) ? ' •' : ''}
                </Item>
              ))}
            </Menu>
          </>
        )}
      </div>
    )
  }
  return (
    <div className="tabRail" data-dragging={!!preview || undefined}>
      <div
        className="tabs"
        role="tablist"
        aria-label="已打開的文件"
        onScroll={(e) => markEdges(e.currentTarget)}
        ref={bar}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) bar.current!.scrollLeft += e.deltaY
        }}
      >
        {tabs.map((t, i) => {
          const g = t.groupId ? groups[t.groupId] : undefined
          return (
            <Fragment key={t.id}>
              {g && tabs[i - 1]?.groupId !== g.id && head(g)}
              {!g?.collapsed && (
                <div
                  {...handlers(t.id, t.groupId)}
                  className={'tab' + (g ? ' grouped' : '')}
                  data-last={(g && tabs[i + 1]?.groupId !== g.id) || undefined}
                  data-dirty={dirty(t) || undefined}
                  style={{ '--hue': g?.hue } as CSSProperties}
                  role="tab"
                  aria-selected={t.id === active}
                  tabIndex={0}
                  title={preview ? undefined : t.filePath || t.title}
                  onClick={() => set({ active: t.id })}
                  onContextMenu={(e) => {
                    if (g) {
                      e.preventDefault()
                      set(detach(get(), t.id))
                      notify('已移出「' + g.name + '」')
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return
                    if (e.key === 'Enter') set({ active: t.id })
                    if (e.key === 'Delete') close(t.id)
                    if (e.altKey && e.key === 'ArrowDown' && g) set(detach(get(), t.id))
                    if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                      e.preventDefault()
                      const left = e.key === 'ArrowLeft',
                        dest = tabs[i + (left ? -1 : 1)]
                      if (dest)
                        set(
                          move(get(), t.id, {
                            id: dest.id,
                            zone: e.shiftKey ? 'join' : left ? 'before' : 'after',
                          }),
                        )
                    }
                  }}
                >
                  {t.parseStatus === 'parsing' ? <LoaderCircle className="spin" /> : <FileText />}
                  <span className="truncate">{t.title}</span>
                  <Status doc={t} />
                  {dirty(t) && <i aria-label="未保存" />}
                  <Icon
                    label={'關閉 ' + t.title}
                    onClick={(e) => {
                      e.stopPropagation()
                      close(t.id)
                    }}
                  >
                    <X />
                  </Icon>
                </div>
              )}
            </Fragment>
          )
        })}
      </div>
      <Icon className="new" label="新建文稿" onClick={createBlank}>
        <Plus />
      </Icon>
      {overflow && (
        <Menu
          trigger={
            <button className="tabPicker" aria-label="所有文件" title="所有文件">
              <ChevronDown />
            </button>
          }
        >
          {tabs.map((t) => (
            <Item
              className="fileItem"
              key={t.id}
              title={t.filePath || t.title}
              onSelect={() => focusTab(t.id, t.groupId)}
            >
              {t.groupId ? (
                <i className="groupDot" style={{ '--hue': groups[t.groupId].hue } as CSSProperties} />
              ) : (
                <FileText />
              )}
              <span className="truncate">
                {t.title}
                {dirty(t) ? ' •' : ''}
              </span>
              {t.groupId && <small className="truncate">{groups[t.groupId].name}</small>}
              {active === t.id && <Check />}
            </Item>
          ))}
        </Menu>
      )}
      {preview && (
        <>
          <div
            aria-hidden="true"
            className="tabLight"
            data-lit={(preview.drop && preview.drop.zone !== 'join') || undefined}
          />
          <div aria-hidden="true" className="tabFlight">
            {groups[preview.from] ? <FolderOpen /> : <FileText />}
          </div>
        </>
      )}
    </div>
  )
}
