import { initialReview, type Report } from '../core/review'
import type { TabDocument as Doc } from '../types/document'
import { current, dirty, get, set, open, update, notify, replace, downloadText } from './workspace'
let session = ''
let workspace = false
const api = async (path: string, init?: RequestInit) => {
  const res = await fetch('/api/' + path, {
    ...init,
    headers: { 'X-Folio': session, 'Content-Type': 'application/json' },
    cache: 'no-store',
  })
  if (!res.ok) throw Error(res.status === 409 ? 'conflict' : '讀取或寫入失敗')
  return res.json()
}
async function read(path: string) {
  const { raw, date } = await api('file?path=' + encodeURIComponent(path))
  return { title: path.split('/').at(-1)!, filePath: path, raw, date, local: true }
}
export async function load(path: string) {
  const t = get().tabs.find((t) => t.local && t.filePath === path)
  if (t) {
    set({ active: t.id })
    return
  }
  try {
    open([await read(path)])
  } catch {
    notify('無法讀取此文件，請檢查路徑與 UTF-8 編碼')
  }
}
export async function save(exportCopy = false) {
  const doc = current()
  if (!doc || doc.review.pending) return
  const { id, rawContent: raw, title, base, filePath } = doc
  if (
    !exportCopy &&
    doc.local &&
    dirty(doc) &&
    doc.review.state === 'returned' &&
    !confirm('本輪已發回，親改內容仍是建議。確定把建議寫入原文件嗎？')
  )
    return
  if (exportCopy || !doc.local || (doc.mode === 'read' && !dirty(doc))) {
    downloadText(raw, title)
    if (!doc.local) update(id, { base: raw })
    notify('已請求下載 ' + title)
    return
  }
  try {
    await api('file', { method: 'PUT', body: JSON.stringify({ path: filePath, raw, base }) })
    update(id, { base: raw, conflict: false })
    notify('已保存至本地文件')
  } catch (error) {
    if ((error as Error).message === 'conflict') update(id, { conflict: true })
    notify('保存失敗，已保留當前修改')
  }
}
async function refresh(path: string, force = false) {
  const t = get().tabs.find((t) => t.local && t.filePath === path)
  if (!t) return
  try {
    const { raw, date } = await read(path)
    const latest = get().tabs.find((v) => v.id === t.id)
    if (!latest || latest.review.pending) return
    if (!force && latest.base === raw) {
      update(t.id, { conflict: false })
      return
    }
    if (
      !force &&
      ((!!latest.review.reviewId && !latest.review.state) ||
        (latest.rawContent !== raw &&
          ((!latest.review.state && (latest.review.notes.length || latest.review.draft)) ||
            dirty(latest) ||
            (document.querySelector('[data-editing]') && latest.id === get().active))))
    ) {
      update(t.id, { conflict: true })
      return
    }
    replace(t.id, raw, 'external')
    update(t.id, { date, base: raw, conflict: false })
  } catch {
    update(t.id, { conflict: true })
  }
}
export function reload() {
  const path = current()?.filePath
  if (path && confirm('重新從磁盤讀取會放棄當前未保存的修改，繼續嗎？')) void refresh(path, true)
}
type Incoming = {
  reviewId: string
  documentId: string
  sender: string
  filePath?: string
  raw: string
  title: string
  date?: string
  baseVersion: string
  focus: boolean
  group?: string
}
function receive(p: Incoming) {
  const t = get().tabs.find(
    (t) => t.review.documentId === p.documentId || (!!p.filePath && t.local && t.filePath === p.filePath),
  )
  const { reviewId, documentId, sender, baseVersion } = p
  const review = { ...initialReview(p.raw), reviewId, documentId, sender, baseVersion }
  const canFocus =
    p.focus && !document.querySelector('[data-editing],[role=dialog],.reviewDraft textarea:focus')
  if (t) {
    if (canFocus) {
      const groups = get().groups
      set({
        active: t.id,
        ...(t.groupId
          ? { groups: { ...groups, [t.groupId]: { ...groups[t.groupId], collapsed: false } } }
          : {}),
      })
    }
    if (t.review.reviewId === reviewId) return false
    if (
      (dirty(t) && !t.review.state) ||
      t.review.pending ||
      (!t.review.state && (t.review.notes.length || t.review.draft)) ||
      (t.id === get().active && document.querySelector('[data-editing]'))
    ) {
      if (t.base !== p.raw) update(t.id, { conflict: true })
      notify('本頁仍有未完成的修改或批註，已保留當前版本')
      return true
    }
    const previousReview = t.review.submitted
      ? { raw: t.rawContent, report: t.review.submitted }
      : t.previousReview
    replace(t.id, p.raw, 'external')
    update(t.id, {
      previousReview,
      title: p.title,
      reviewKey: undefined,
      base: p.raw,
      review: {
        ...review,
        snapshot: p.raw === t.rawContent && t.parseStatus === 'ready' ? t.tables : undefined,
      },
      date: p.date,
      conflict: false,
      progress: 0,
      scroll: 0,
      history: [],
      future: [],
      section: '',
    })
  } else {
    open(
      [{ title: p.title, raw: p.raw, local: !!p.filePath, filePath: p.filePath, date: p.date, review }],
      false,
      { focus: canFocus, group: p.group },
    )
  }
  if (!canFocus) notify('收到新文稿 · ' + p.title)
  return false
}
async function subscribe() {
  if (import.meta.env.MODE === 'pages') return false
  try {
    const res = await fetch('/api/session', { headers: { 'X-Folio': 'local' }, cache: 'no-store' })
    if (!res.ok) return false
    const data = await res.json()
    session = data.session
    workspace = !!data.workspace
  } catch {
    return false
  }
  const ws = new WebSocket('ws://' + location.host + '/api/events')
  function ready() {
    if (ws.readyState === 1)
      ws.send(
        JSON.stringify({
          event: 'ready',
          session,
          focus: document.hasFocus(),
          documents: get()
            .tabs.map((t) => t.review.documentId)
            .filter(Boolean),
        }),
      )
  }
  ws.onopen = () => {
    ready()
    window.addEventListener('focus', ready)
    set({ connected: true, mounted: workspace })
    get()
      .tabs.filter((t) => t.local)
      .forEach((t) => refresh(t.filePath!))
  }
  ws.onmessage = ({ data }) => {
    const { path, event, payload } = JSON.parse(data)
    if (event === 'tab:open') {
      const conflict = receive(payload)
      ws.send(JSON.stringify({ event: 'ack', reviewId: payload.reviewId, conflict }))
      ready()
      return
    }
    if (workspace && event !== 'change')
      api('list')
        .then(({ files }) => set({ files }))
        .catch(() => {})
    void refresh(path)
  }
  ws.onclose = () => {
    window.removeEventListener('focus', ready)
    set({ connected: false, mounted: false })
    setTimeout(async function retry() {
      if (!(await subscribe())) setTimeout(retry, 2400)
    }, 1800)
  }
  return true
}
export async function init() {
  try {
    if (!(await subscribe())) throw Error('standalone')
    const { files } = (await api('list')) as { files: string[] }
    if (!Array.isArray(files)) throw Error('standalone')
    set({ files })
    if (files.length && !get().tabs.length) {
      await load(files[0])
      set({ ready: true })
      return
    }
  } catch {
    /* standalone web app */
  } finally {
    if (get().tabs.length) set({ ready: true })
  }
  try {
    const examplesBase = import.meta.env.BASE_URL + 'examples/'
    const assetMap = Object.fromEntries(
      ['swiss-roll', 'neighbors'].map((name) => {
        const path = 'figures/' + name + '.png'
        return [path, examplesBase + path]
      }),
    )
    const examples = ['流形學習.md', '實驗記錄.md', 'README.md']
    const sample = new URLSearchParams(location.search).get('example')
    if (sample === 'charts') examples.unshift('可視化示例.md')
    if (sample === 'review') examples.splice(0, examples.length, '審閱示例.md')
    const inputs = await Promise.all(
      examples.map(async (title) => {
        const response = await fetch(examplesBase + title)
        if (!response.ok) throw Error()
        return { title, raw: await response.text(), assetMap }
      }),
    )
    if (!get().tabs.length) {
      const id = open(inputs)
      if (sample === 'review' && id && innerWidth >= 1024) update(id, { drawer: 'review' })
    }
  } catch {
    notify('請打開 Markdown 文件')
  } finally {
    set({ ready: true })
  }
}

export async function sendDecision(doc: Doc, report: Report, submission: string) {
  const approve = report.status === 'approved'
  if (doc.review.reviewId) {
    await api('decision', {
      method: 'POST',
      body: JSON.stringify({
        reviewId: doc.review.reviewId,
        report,
        submission,
        ...(approve && doc.local ? { base: doc.base, raw: doc.rawContent } : {}),
      }),
    })
  } else if (approve && doc.local) {
    await api('file', {
      method: 'PUT',
      body: JSON.stringify({ path: doc.filePath, base: doc.base, raw: doc.rawContent }),
    })
  } else if (approve && dirty(doc)) downloadText(doc.rawContent, doc.title)
}
export async function followWiki(doc: Doc, link: string) {
  const [file, heading] = link.split('#')
  const path = file.replace(/\.md$/i, '') + '.md'
  const test = (p: string) => p === path || p.endsWith('/' + path)
  const tabs = get().tabs.filter((d) => test(d.filePath || d.title))
  const files = get().files.filter(test)
  if (file) {
    if (tabs.length === 1) set({ active: tabs[0].id })
    else if (doc.local && files.length === 1) await load(files[0])
    else {
      notify('未找到唯一的關聯文稿，請先打開所在文件夾')
      return
    }
  }
  if (!heading) return
  const id = get().active
  for (let i = 0; i < 30 && get().active === id; i++) {
    await new Promise((r) => setTimeout(r, 50))
    const h = current()?.headings.find((h) => h.text === heading)
    const el = h && document.getElementById(h.blockId)
    if (el) {
      el.scrollIntoView()
      return
    }
  }
  notify('未找到對應章節')
}
