import { useEffect } from 'react'
import type { TabDocument as Doc, DocumentBlock } from '../types/document'
import { initialReview, noteAt, hash, type Review, type Report } from '../core/review'
import { get, update, notify } from './workspace'
import { sendDecision } from './local'
export function revise(id: string, fields: Partial<Review>, options: Partial<Doc> = {}) {
  const doc = get().tabs.find((t) => t.id === id)
  if (doc && !doc.review.pending) update(id, { ...options, review: { ...doc.review, ...fields } })
}
export function annotate(
  doc: Doc,
  b: DocumentBlock,
  text?: string,
  cell?: { row: number; col: number },
  span?: { endId?: string; occurrence?: number },
) {
  const live = get().tabs.find((t) => t.id === doc.id)
  if (!live || live.parseStatus !== 'ready' || live.review.pending) return
  if (live.review.state) {
    update(live.id, { drawer: 'review' })
    notify('本輪審閱已提交，可在側欄開始新一輪')
    return
  }
  const draft = live.review.draft
  if (draft?.comment.trim()) {
    update(doc.id, { drawer: 'review' })
    notify('請先完成當前批註')
    return
  }
  revise(doc.id, { draft: noteAt(live, b, text, cell, span) }, { drawer: 'review' })
  window.getSelection()?.removeAllRanges()
}
export function quickEdit(doc: Doc, b: DocumentBlock) {
  if (doc.parseStatus !== 'ready' || doc.review.pending) return
  update(doc.id, { mode: 'dev', drawer: '', readingDrawer: doc.drawer, editTarget: b.id })
}
export function today() {
  const date = new Date()
  const key = 'folio:journal:' + date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate()
  let counts = { reviewed: 0, edited: 0, returned: 0 }
  try {
    counts = JSON.parse(localStorage.getItem(key) || 'null') || counts
  } catch {}
  return { key, counts }
}
export async function submit(doc: Doc, report: Report) {
  const latest = get().tabs.find((t) => t.id === doc.id)
  if (
    !latest ||
    latest.revision !== doc.revision ||
    latest.review.reviewId !== doc.review.reviewId ||
    latest.review.notes !== doc.review.notes ||
    latest.review.pending ||
    latest.review.state ||
    latest.conflict
  )
    throw Error('文稿已更新，請重新核對')
  const id = doc.id
  revise(id, { pending: 'submitting' })
  try {
    const submission = await hash(JSON.stringify(report))
    await sendDecision(doc, report, submission)
  } catch (e) {
    const conflict = (e as Error).message === 'conflict'
    update(id, { review: { ...doc.review, pending: undefined }, conflict: conflict && doc.local })
    throw Error(
      conflict
        ? '文件版本或審閱狀態已變化，未覆蓋原件。'
        : '回傳失敗，請檢查服務和審閱有效期。意見仍可複製。',
    )
  }
  const approved = report.status === 'approved'
  const { key, counts } = today()
  counts.reviewed++
  counts.edited += report.changes.length
  if (!approved) counts.returned++
  try {
    localStorage.setItem(key, JSON.stringify(counts))
  } catch {}
  const changed = approved && doc.review.basis !== doc.rawContent
  if (changed && doc.reviewKey)
    try {
      localStorage.removeItem(doc.reviewKey)
    } catch {}
  update(id, {
    reviewKey: changed ? undefined : doc.reviewKey,
    review: {
      ...doc.review,
      ...(changed ? { basis: doc.rawContent, snapshot: doc.tables } : {}),
      state: report.status,
      pending: undefined,
      submitted: JSON.stringify(report),
    },
    ...(approved && (doc.local || !doc.review.reviewId) ? { base: doc.rawContent, conflict: false } : {}),
  })
  notify(
    doc.review.reviewId
      ? '審閱已提交，可由呈遞方讀取'
      : approved
        ? '已批准本版'
        : '審閱意見已整理，可複製給對方',
  )
}
// Version-bound local annotations are independent of private highlights and source bytes.
export function useReview(doc?: Doc) {
  const basis = doc?.review.basis
  useEffect(() => {
    if (!doc) return
    if (!doc.review.started) revise(doc.id, { started: Date.now() })
    if (doc.reviewKey) return
    let alive = true
    void hash((doc.review.reviewId || doc.filePath || doc.title) + '\0' + basis).then((hash) => {
      const key = 'folio:notes:v1:' + hash
      const live = get().tabs.find((t) => t.id === doc.id)
      if (!alive || !live || live.review.basis !== basis) return
      try {
        const restored = JSON.parse(localStorage.getItem(key) || 'null')
        if (
          restored &&
          Array.isArray(restored.notes) &&
          !live.review.notes.length &&
          !live.review.state &&
          !live.review.draft
        )
          revise(live.id, { notes: restored.notes, state: restored.state, submitted: restored.submitted })
      } catch {}
      update(live.id, { reviewKey: key })
    })
    return () => {
      alive = false
    }
  }, [doc?.id, basis, doc?.review.reviewId, doc?.reviewKey])
  useEffect(() => {
    if (!doc?.reviewKey) return
    const { notes, state, submitted } = doc.review
    try {
      if (notes.length || state)
        localStorage.setItem(doc.reviewKey, JSON.stringify({ notes, state, submitted }))
      else localStorage.removeItem(doc.reviewKey)
    } catch {
      notify('本地空間不足，批註僅保留在當前頁面')
    }
  }, [doc?.id, doc?.reviewKey, doc?.review.notes, doc?.review.state])
}
export function nextRound(doc: Doc) {
  if (doc.reviewKey && !doc.review.reviewId)
    try {
      localStorage.removeItem(doc.reviewKey)
    } catch {}
  update(doc.id, {
    reviewKey: !doc.review.reviewId && doc.review.basis === doc.rawContent ? doc.reviewKey : undefined,
    previousReview: doc.review.submitted
      ? { raw: doc.rawContent, report: doc.review.submitted }
      : doc.previousReview,
    review: { ...initialReview(doc.rawContent), snapshot: doc.tables, started: Date.now() },
  })
}
