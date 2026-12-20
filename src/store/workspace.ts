import { storedPaper, type Paper } from '../core/papers'
import { initialReview, relocate, type Review } from '../core/review'
import { makeGroup, tidy, batchNames, type Groups } from './groups'
import { create } from 'zustand'
import type { TabDocument, DocumentBlock, Parsed, ReadingMark } from '../types/document'
import { applyBlockPatch, eolOf, decode } from '../core/patch/applyBlockPatch'
type Doc = TabDocument
export type Input = {
  title: string
  raw: string
  filePath?: string
  local?: boolean
  date?: string
  assetMap?: Record<string, string>
  blank?: boolean
  review?: Review
}
type Workspace = {
  groups: Groups
  tabs: Doc[]
  active: string
  dark: boolean
  lightPaper: Paper
  darkPaper: Paper
  trial?: Paper
  size: number
  wide: boolean
  penColor: ReadingMark['color']
  notice: string
  connected: boolean
  mounted: boolean
  files: string[]
  ready: boolean
}
export const useStore = create<Workspace>(() => ({
  groups: {},
  tabs: [],
  active: '',
  dark: false,
  lightPaper: storedPaper(false),
  darkPaper: storedPaper(true),
  size: Number(localStorage.textSize) || 17,
  wide: false,
  penColor: 'gold',
  notice: '',
  connected: false,
  mounted: false,
  files: [],
  ready: false,
}))
export const activePaper = (s: Workspace) => s.trial ?? (s.dark ? s.darkPaper : s.lightPaper)
export const set = useStore.setState
export const get = useStore.getState
export const current = () => get().tabs.find((t) => t.id === get().active)
export const dirty = (doc: Doc) => doc.rawContent !== doc.base
export const update = (id: string, patch: Partial<Doc>) =>
  set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
let timeout: number
export function notify(notice: string) {
  clearTimeout(timeout)
  set({ notice })
  timeout = window.setTimeout(() => set({ notice: '' }), 3000)
}
const worker = new Worker(new URL('../core/parser/worker.ts', import.meta.url), { type: 'module' })
const timers = new Map<string, number>()
function schedule(doc: Doc, wait = 0) {
  clearTimeout(timers.get(doc.id))
  timers.set(
    doc.id,
    window.setTimeout(() => {
      worker.postMessage({ id: doc.id, raw: doc.rawContent, revision: doc.revision })
      timers.delete(doc.id)
    }, wait),
  )
}
worker.onmessage = ({
  data,
}: {
  data: { id: string; revision: number; result: Parsed; error?: string }
}) => {
  const tab = get().tabs.find((t) => t.id === data.id)
  if (!tab || tab.revision !== data.revision) return
  if (data.error) {
    notify('解析失敗，可在源碼中修改')
    update(tab.id, { parseStatus: 'error' })
    return
  }
  const r = tab.review
  const review = {
    ...r,
    snapshot: r.snapshot ?? (r.basis === tab.rawContent ? data.result.tables : undefined),
    notes: r.notes.map((n) => relocate(n, data.result.blocks, tab.blocks)),
    draft: r.draft && relocate(r.draft, data.result.blocks, tab.blocks),
  }
  update(tab.id, { ...data.result, parseStatus: 'ready', review })
}
worker.onerror = () => {
  notify('解析線程異常，請刷新重試')
  get()
    .tabs.filter((t) => t.parseStatus === 'parsing')
    .forEach((t) => update(t.id, { parseStatus: 'error' }))
}
export function open(
  inputs: Input[],
  batch = false,
  preferences: { focus?: boolean; group?: string } = {},
) {
  const tabs = inputs.map(({ title, raw, filePath, local, date, assetMap, blank, review }): Doc => ({
    id: crypto.randomUUID(),
    title,
    mode: blank ? 'dev' : 'read',
    marks: [],
    base: raw,
    rawContent: raw,
    review: review || initialReview(raw),
    eol: eolOf(raw),
    filePath,
    local,
    date,
    assetMap: assetMap ?? {},
    parseStatus: 'parsing',
    blocks: [],
    tables: [],
    figures: [],
    headings: [],
    words: 0,
    drawer: window.innerWidth >= 1024 && !blank ? 'outline' : '',
    ratio: 46,
    scroll: 0,
    progress: 0,
    section: '',
    revision: 0,
    history: [],
    future: [],
  }))
  if (!tabs.length) return
  const groups = { ...get().groups }
  const buckets = new Map<string | undefined, Doc[]>()
  const names = batch ? batchNames(tabs.map((t) => t.filePath || t.title)) : []
  tabs.forEach((tab, i) => {
    const key = names[i]
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(tab)
  })
  for (const [name, members] of buckets) {
    if (name === undefined) continue
    const g = makeGroup(groups, name)
    groups[g.id] = g
    for (const t of members) t.groupId = g.id
  }
  const incoming = Array.from(buckets.values()).flat()
  const all = [...get().tabs]
  let index = all.length
  if (preferences.group) {
    const g =
      Object.values(groups).find((x) => x.name === preferences.group) ||
      makeGroup(groups, preferences.group)
    groups[g.id] = { ...g, collapsed: false }
    const end = all.findLastIndex((t) => t.groupId === g.id)
    if (end >= 0) index = end + 1
    for (const tab of incoming) tab.groupId = g.id
  }
  all.splice(index, 0, ...incoming)
  set({
    groups,
    tabs: all,
    active: preferences.focus === false && get().active ? get().active : tabs[0].id,
  })
  tabs.forEach((t) => schedule(t))
  return tabs[0].id
}
let sequence = 0
export const createBlank = () => open([{ title: '未命名' + ++sequence + '.md', raw: '', blank: true }])
export function close(id: string) {
  const { tabs, active } = get(),
    i = tabs.findIndex((t) => t.id === id),
    doc = tabs[i]
  if (doc?.review.pending) return
  if (
    !doc ||
    ((dirty(doc) || doc.review.draft?.comment || (!doc.review.state && doc.review.notes.length)) &&
      !confirm('「' + doc.title + '」有未保存的修改。確定放棄修改並關閉嗎？'))
  )
    return
  const rest = tabs.filter((t) => t.id !== id)
  set({ ...tidy(rest, get().groups), active: id === active ? (rest[i] ?? rest.at(-1))?.id || '' : active })
  clearTimeout(timers.get(id))
  timers.delete(id)
  if (!rest.some((t) => t.assetMap === doc.assetMap))
    Object.values(doc.assetMap)
      .filter((u) => u.startsWith('blob:'))
      .forEach((u) => URL.revokeObjectURL(u))
}
let last = { id: '', at: 0 }
export function replace(
  id: string,
  raw: string,
  mode: 'typing' | 'block' | 'undo' | 'redo' | 'external' = 'block',
) {
  const t = get().tabs.find((t) => t.id === id)
  if (!t || (mode !== 'external' && t.mode !== 'dev') || t.rawContent === raw) return
  if (t.review.pending) return
  const typing = mode === 'typing',
    group = typing && last.id === id && Date.now() - last.at < 550
  const limit = Math.max(3, Math.min(100, Math.floor(15000000 / (t.rawContent.length || 1))))
  const history =
    mode === 'external'
      ? []
      : mode === 'undo'
        ? t.history.slice(0, -1)
        : group
          ? t.history
          : [...t.history, t.rawContent].slice(-limit)
  const future =
    mode === 'undo' ? [...t.future, t.rawContent] : mode === 'redo' ? t.future.slice(0, -1) : []
  last = { id: typing ? id : '', at: Date.now() }
  const doc: Doc = {
    ...t,
    reviewKey:
      mode === 'external' || (t.review.state && (t.review.reviewId || t.review.basis !== t.rawContent))
        ? undefined
        : t.reviewKey,
    review:
      mode === 'external'
        ? initialReview(raw)
        : t.review.state
          ? { ...initialReview(t.rawContent), snapshot: t.tables, started: Date.now() }
          : t.review,
    previousReview: t.review.submitted
      ? { raw: t.rawContent, report: t.review.submitted }
      : t.previousReview,
    rawContent: raw,
    markKey: undefined,
    revision: t.revision + 1,
    history,
    future,
    parseStatus: 'parsing',
    ...(mode === 'external' ? { base: raw, eol: eolOf(raw), conflict: false } : {}),
  }
  update(id, doc)
  schedule(doc, typing ? 130 : 0)
}
export function patch(id: string, b: DocumentBlock, value: string) {
  const doc = get().tabs.find((t) => t.id === id)
  if (doc?.mode !== 'dev') return false
  if (doc.rawContent.slice(b.position.startOffset, b.position.endOffset) !== b.rawMarkdown) {
    notify('源文位置已變化，請核對後重新編輯')
    return false
  }
  replace(id, applyBlockPatch(doc.rawContent, b.position, value))
  return true
}
export function travel(redo = false) {
  const t = current()
  if (t?.mode !== 'dev') return
  const raw = (redo ? t.future : t.history).at(-1)
  if (raw !== undefined) replace(t.id, raw, redo ? 'redo' : 'undo')
}
export function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
export function downloadText(raw: string, title: string, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([raw], { type: type + ';charset=utf-8' }))
  download(url, title)
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export async function copy(s: string) {
  try {
    await navigator.clipboard.writeText(s)
    notify('已複製到剪貼板')
    return true
  } catch {
    notify('無法寫入剪貼板，請允許剪貼板權限')
    return false
  }
}
export function resolveAsset(t: Doc, src: string) {
  if (/^(https?:\/\/|data:image\/(?:jpeg|png|gif|webp|avif);base64,)/i.test(src)) return src
  let relative = src
  try {
    relative = decodeURIComponent(src.split(/[?#]/)[0])
  } catch {
    return ''
  }
  const parts = relative.startsWith('/') ? [] : (t.filePath || '').split('/').slice(0, -1)
  for (const part of relative.replaceAll('\\', '/').split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  const path = parts.join('/')
  if (t.local) return '/api/image?path=' + encodeURIComponent(path)
  if (t.assetMap[path]) return t.assetMap[path]
  const candidates = Object.keys(t.assetMap).filter((f) => f.endsWith('/' + relative))
  return candidates.length === 1 ? t.assetMap[candidates[0]] : ''
}
type Entry = FileSystemEntry
async function readEntry(e: Entry): Promise<[string, File][]> {
  if (e.isFile)
    return new Promise((resolve, reject) =>
      (e as FileSystemFileEntry).file((f) => resolve([[e.fullPath.slice(1), f]]), reject),
    )
  const reader = (e as FileSystemDirectoryEntry).createReader(),
    children: Entry[] = []
  for (;;) {
    const list = await new Promise<Entry[]>((resolve, reject) => reader.readEntries(resolve, reject))
    if (!list.length) break
    children.push(...list)
  }
  return (await Promise.all(children.filter((c) => !c.name.startsWith('.')).map(readEntry))).flat()
}
export async function importFiles(files: FileList, items?: DataTransferItemList) {
  try {
    const entries = Array.from(items || [])
      .map((i) => i.webkitGetAsEntry?.())
      .filter((e): e is Entry => !!e)
    const pairs: [string, File][] = entries.length
      ? (await Promise.all(entries.map(readEntry))).flat()
      : Array.from(files, (f) => [f.webkitRelativePath || f.name, f])
    const markdown = pairs.filter(([p]) => /\.(md|markdown|mdown)$/i.test(p))
    if (!markdown.length) {
      notify('請選擇 Markdown 文件或包含它的文件夾')
      return
    }
    const assetMap: Record<string, string> = Object.create(null)
    for (const [p, f] of pairs)
      if (/\.(png|gif|avif|svg|jpe?g|webp|bmp)$/i.test(p)) assetMap[p] = URL.createObjectURL(f)
    const inputs = await Promise.all(
      markdown.map(async ([p, f]) => {
        try {
          return {
            title: f.name,
            filePath: p,
            raw: decode(await f.arrayBuffer()),
            assetMap,
            date: new Date(f.lastModified).toLocaleDateString('sv-SE'),
          }
        } catch {
          return null
        }
      }),
    )
    open(
      inputs.filter((v) => v !== null),
      true,
    )
    if (inputs.includes(null)) notify('已跳過無法讀取的文件，請使用 UTF-8 編碼')
  } catch {
    notify('讀取失敗，請重新選擇文件或文件夾')
  }
}
