import { useEffect, useRef, useState, type RefObject, type PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { get, set } from '../../store/workspace'
import { move, type Drop } from '../../store/groups'

type Preview = { from: string; drop?: Drop; left?: string; right?: string }
const items = (bar: HTMLElement) => Array.from(bar.querySelectorAll<HTMLElement>('[data-tab-id]'))
const key = (node?: HTMLElement) => node?.dataset.tabId

// Use layout positions rather than animated bounding boxes for hit testing.
// The small gap opened between neighbors must not move the drop boundary.
function position(bar: HTMLElement, from: string, x: number, y: number): Preview {
  const rail = bar.parentElement!
  const box = bar.getBoundingClientRect()
  const preview: Preview = { from }
  if (y < box.top - 10 || y > box.bottom + 10 || x < box.left - 5 || x > rail.getBoundingClientRect().right)
    return preview
  const list = items(bar)
  const local = x - box.left + bar.scrollLeft
  const index = list.findIndex((n) => local <= n.offsetLeft + n.offsetWidth + 2)
  const hit = list[index]
  let slot = index
  if (!hit || x >= box.right) {
    preview.drop = { id: 'end', zone: 'after' }
    slot = list.length
  } else {
    const id = key(hit)!
    if (id === from || hit.dataset.memberOf === from) return preview
    const ratio = (local - hit.offsetLeft) / hit.offsetWidth
    const zone = ratio < 0.29 ? 'before' : ratio > 0.71 ? 'after' : 'join'
    preview.drop = { id, zone }
    if (zone === 'join') return preview
    const group = hit.dataset.memberOf
    if (group && (hit.classList.contains('groupHead') || get().groups[from])) {
      const first = list.findIndex((n) => n.dataset.memberOf === group)
      const last = list.findLastIndex((n) => n.dataset.memberOf === group)
      slot = zone === 'after' ? last + 1 : first
    } else if (zone === 'after') slot++
    else if (
      group &&
      key(list[index - 1]) === group &&
      !list.some((n) => key(n) === from && n.dataset.memberOf === group)
    )
      slot--
  }
  preview.left = key(list[slot - 1])
  preview.right = key(list[slot])
  const next = list[slot]
  const last = list.at(-1)
  const notch = next ? next.offsetLeft - 2 : last ? last.offsetLeft + last.offsetWidth + 2 : 0
  // Limit the light to the visible strip, including its scrolled endpoints.
  rail.style.setProperty('--notch', Math.max(1, Math.min(box.width - 1, notch - bar.scrollLeft)) + 'px')
  return preview
}
function animateMove(bar: HTMLElement, previous: Map<string, number>, from: string, x: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const node of items(bar)) {
    const id = key(node)!
    const rect = node.getBoundingClientRect()
    const start = id === from ? x - rect.width / 2 : previous.get(id)
    if (start === undefined) continue
    const dx = start - rect.left
    if (Math.abs(dx) < 1 && id !== from) continue
    node.animate(
      [
        { transform: 'translateX(' + dx + 'px) scale(' + (id === from ? 0.87 : 1) + ')' },
        { transform: 'translateX(0) scale(1)' },
      ],
      { duration: 195, easing: 'cubic-bezier(.2,.8,.24,1)' },
    )
  }
}

export function useTabDrag(ref: RefObject<HTMLDivElement | null>) {
  const [preview, show] = useState<Preview>()
  const motion = useRef(false)
  const release = useRef<() => void>(() => {})
  useEffect(() => () => release.current(), [])
  function start(e: ReactPointerEvent<HTMLElement>, id: string) {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('input,button:not(.groupLabel)'))
      return
    release.current()
    const bar = ref.current!
    const rail = bar.parentElement!
    const controller = new AbortController()
    const opts = { signal: controller.signal, capture: true }
    const { clientX: startX, clientY: startY, pointerId, pointerType } = e
    const initialScroll = bar.scrollLeft,
      began = performance.now()
    rail.style.setProperty('--notch', startX - bar.getBoundingClientRect().left + 'px')
    let x = startX,
      y = startY,
      frame = 0,
      scrollOnly = false
    function redraw() {
      const next = position(bar, id, x, y)
      rail.style.setProperty('--flight-x', Math.max(2, Math.min(innerWidth - 34, x - 14)) + 'px')
      rail.style.setProperty('--flight-y', Math.min(innerHeight - 34, y + 5) + 'px')
      show((last) =>
        last?.from === id && last.drop?.id === next.drop?.id && last.drop?.zone === next.drop?.zone
          ? last
          : next,
      )
    }
    function glide() {
      frame = 0
      const box = bar.getBoundingClientRect()
      if (y < box.top - 8 || y > box.bottom + 8 || x < box.left || x > box.right) return
      const speed = Math.min(0, x - box.left - 26) + Math.max(0, x - box.right + 26)
      const old = bar.scrollLeft
      bar.scrollLeft += speed * 0.42
      if (old !== bar.scrollLeft) {
        redraw()
        frame = requestAnimationFrame(glide)
      }
    }
    function track(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return
      x = ev.clientX
      y = ev.clientY
      if (!motion.current) {
        if (Math.hypot(x - startX, y - startY) < 5) return
        scrollOnly =
          pointerType === 'touch' && performance.now() - began < 210 && bar.scrollWidth > bar.clientWidth
        motion.current = true
        bar.setPointerCapture(pointerId)
      }
      if (scrollOnly) {
        bar.scrollLeft = initialScroll + startX - x
        return
      }
      redraw()
      if (!frame) frame = requestAnimationFrame(glide)
    }
    function cleanup() {
      controller.abort()
      cancelAnimationFrame(frame)
      if (bar.hasPointerCapture(pointerId)) bar.releasePointerCapture(pointerId)
      motion.current = false
      release.current = () => {}
    }
    function finish(ev?: PointerEvent) {
      if (ev && ev.pointerId !== pointerId) return
      const dragging = motion.current && !scrollOnly
      cleanup()
      if (!dragging) return
      const drop = ev && position(bar, id, ev.clientX, ev.clientY).drop
      const state = get()
      const moved = drop ? move(state, id, drop) : state
      const before = new Map(items(bar).map((node) => [key(node)!, node.getBoundingClientRect().left]))
      flushSync(() => {
        show(undefined)
        if (moved !== state) set(moved)
      })
      if (moved !== state) animateMove(bar, before, id, x)
    }
    release.current = cleanup
    window.addEventListener('pointermove', track, opts)
    window.addEventListener('pointerup', finish, opts)
    window.addEventListener(
      'pointercancel',
      (ev) => {
        if (ev.pointerId === pointerId) finish()
      },
      opts,
    )
    window.addEventListener('blur', () => finish(), { signal: controller.signal })
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key === 'Escape' && motion.current) {
          ev.stopPropagation()
          finish()
        }
      },
      opts,
    )
  }
  function handlers(id: string, group?: string) {
    return {
      'data-tab-id': id,
      'data-member-of': group,
      'data-drop': preview?.drop?.id === id ? preview.drop.zone : undefined,
      'data-moving': (!!preview && (preview.from === id || preview.from === group)) || undefined,
      'data-shift': preview?.left === id ? 'left' : preview?.right === id ? 'right' : undefined,
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => start(e, id),
    }
  }
  return { handlers, motion, preview }
}
