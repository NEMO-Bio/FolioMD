import { words as w } from '../../core/review'
import { useEffect, useState, useRef } from 'react'
import {
  Check,
  Copy,
  Feather,
  FilePenLine,
  PenLine,
  Undo2,
  Trash2,
  ScrollText,
  ArrowUpRight,
  CheckCheck,
  MessageSquarePlus,
  X,
} from 'lucide-react'
import { seals, status, sourceLabel, prompt, reportFor, type Note, type Report } from '../../core/review'
import type { TabDocument as Doc, DocumentBlock } from '../../types/document'
import { copy, update, notify, dirty, downloadText } from '../../store/workspace'
import { revise, annotate, quickEdit, submit, today, nextRound } from '../../store/reviews'
import { Icon, Modal } from '../controls'
import './review.css'
export function Status({ doc }: { doc: Doc }) {
  const s = status(doc)
  return (
    <small className="reviewState" data-status={s} title={w[s]}>
      {w[s]}
    </small>
  )
}
export function Byline({ doc }: { doc: Doc }) {
  const sender = doc.review.sender
  if (!sender) return null
  return (
    <span className="byline">
      {w.at}　{sourceLabel(sender)}
    </span>
  )
}
export function MarginTools({ doc, b, edit }: { doc: Doc; b: DocumentBlock; edit: () => void }) {
  const draft = doc.review.draft
  const notes = doc.review.notes.filter((n) => n.blockId === b.id)
  const active = draft?.blockId === b.id
  return (
    <div
      className={
        'viewOnly marginTools' + (active ? ' annotating' : '') + (notes.length ? ' annotated' : '')
      }
      onClick={(e) => e.stopPropagation()}
    >
      {notes.length > 0 && (
        <button
          className="notePin"
          aria-label={w.notes + ' ' + notes.length}
          onClick={() => {
            update(doc.id, { drawer: 'review' })
            requestAnimationFrame(() =>
              document.getElementById('note-' + notes[0].id)?.scrollIntoView({ block: 'nearest' }),
            )
          }}
        >
          {notes.length}
        </button>
      )}
      <div className="marginPair">
        <Icon label={w.ask} onClick={() => annotate(doc, b)}>
          <Feather />
        </Icon>
        <Icon
          label={w.edit}
          className={doc.mode === 'dev' ? 'editBlock' : 'switchEdit'}
          onClick={() => (doc.mode === 'dev' ? edit() : quickEdit(doc, b))}
        >
          <FilePenLine />
        </Icon>
      </div>
    </div>
  )
}
function where(n: Note) {
  return (n.reference === 'draft' ? 'Δ L' : 'L') + n.line + (n.line !== n.endLine ? '–' + n.endLine : '')
}
function focusNote(n: Note, jump: (id: string) => void) {
  const el = document.getElementById(n.blockId)
  if (!el) return notify('原區塊已移動，請按原文片段核對')
  jump(n.blockId)
  el.classList.remove('notePulse')
  requestAnimationFrame(() => el.classList.add('notePulse'))
}
export function NotesPanel({ doc, jump }: { doc: Doc; jump: (id: string) => void }) {
  const { notes, draft, state } = doc.review
  const entry = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (draft) {
      entry.current?.scrollIntoView({ block: 'nearest' })
      entry.current?.focus({ preventScroll: true })
    }
  }, [draft?.id])
  function commit() {
    if (!draft?.comment.trim()) return
    const n = { ...draft, comment: draft.comment.trim() }
    revise(doc.id, {
      notes: notes.some((x) => x.id === n.id) ? notes.map((x) => (x.id === n.id ? n : x)) : [...notes, n],
      draft: undefined,
    })
  }
  const start = () => {
    const b =
      doc.blocks.find((b) => {
        const rect = document.getElementById(b.id)?.getBoundingClientRect()
        return rect && rect.bottom > 135 && b.type !== 'heading'
      }) || doc.blocks.find((b) => b.type === 'heading')
    if (b) annotate(doc, b)
  }
  return (
    <div className="reviewPanel">
      <div className="reviewHeading">
        <b>{state ? w.done : w.review}</b>
        <Status doc={doc} />
      </div>

      {doc.previousReview && (
        <details className="previousReview">
          <summary>對照上輪意見</summary>
          <pre>{prompt(JSON.parse(doc.previousReview.report))}</pre>
          <button
            onClick={() =>
              downloadText(
                doc.previousReview!.raw,
                doc.title.replace(/\.(md|markdown|mdown)$/i, '') + '-review.md',
              )
            }
          >
            下載上輪親改稿
          </button>
        </details>
      )}
      {draft && (
        <div className="reviewDraft">
          <div className="noteMeta">
            <button onClick={() => focusNote(draft, jump)}>
              {where(draft)} · {draft.section}
              <ArrowUpRight />
            </button>
            <Icon label={w.cancel} onClick={() => revise(doc.id, { draft: undefined })}>
              <X />
            </Icon>
          </div>
          <blockquote>{draft.quote}</blockquote>
          <div className="signs">
            {seals.map(([cn, body], i) => {
              return (
                <button
                  key={cn}
                  aria-pressed={draft.seal === i}
                  title={body}
                  onClick={() => {
                    const old = draft.seal === undefined ? '' : seals[draft.seal][1]
                    const additional =
                      old && draft.comment.startsWith(old)
                        ? draft.comment.slice(old.length).trim()
                        : draft.comment.trim()
                    const selected = draft.seal === i ? undefined : i
                    revise(doc.id, {
                      draft: {
                        ...draft,
                        seal: selected,
                        comment:
                          selected === undefined
                            ? additional
                            : body + (additional ? '\n' + additional : ''),
                      },
                    })
                    entry.current?.focus()
                  }}
                >
                  {cn}
                </button>
              )
            })}
          </div>
          <textarea
            ref={entry}
            aria-label={w.notes}
            maxLength={4000}
            rows={4}
            value={draft.comment}
            placeholder={w.note}
            onChange={(e) => revise(doc.id, { draft: { ...draft, comment: e.target.value } })}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) commit()
            }}
          />
          <div className="noteControls">
            <span>⌘ / Ctrl ↵</span>
            <button
              className="stampAction"

              disabled={!draft.comment.trim()}
              onClick={commit}
            >
              {notes.some((n) => n.id === draft.id) ? w.save : w.commit}
            </button>
          </div>
        </div>
      )}
      {!draft && !state && (
        <button className="newNote" onClick={start}>
          <MessageSquarePlus />
          {w.add}
        </button>
      )}
      {!draft && !notes.length && !state && (
        <div className="noteHelp">
          <Feather />
          <strong>{w.empty}</strong>
          <p>選中原文，或輕點段落旁的羽筆。</p>
          <p>私人標記僅自己可見。</p>
        </div>
      )}
      {notes.map((n) => (
        <div id={'note-' + n.id} key={n.id} className={'noteItem' + (n.resolved ? ' resolved' : '')}>
          <div className="noteMeta">
            <button onClick={() => focusNote(n, jump)}>
              {where(n)} · {n.section}
              <ArrowUpRight />
            </button>
          </div>
          <blockquote>{n.quote}</blockquote>
          {n.seal !== undefined && <strong>{seals[n.seal][0]}</strong>}
          <p>{n.comment}</p>
          {!state && (
            <div className="noteControls">
              <button
                disabled={!!draft}
                onClick={() =>
                  revise(doc.id, {
                    notes: notes.map((x) => (x.id === n.id ? { ...x, resolved: !x.resolved } : x)),
                  })
                }
              >
                <CheckCheck />
                {n.resolved ? w.resolve : w.undo}
              </button>
              <Icon label={w.change} disabled={!!draft} onClick={() => revise(doc.id, { draft: { ...n } })}>
                <PenLine />
              </Icon>
              <Icon
                label={w.remove}
                disabled={!!draft}
                onClick={() => revise(doc.id, { notes: notes.filter((x) => x.id !== n.id) })}
              >
                <Trash2 />
              </Icon>
            </div>
          )}
        </div>
      ))}
      {(notes.length > 0 || doc.rawContent !== doc.review.basis || state) && (
        <button className="copyReview" onClick={() => void copyReview(doc)}>
          <Copy />
          {w.copy}
        </button>
      )}
      {state && (
        <button className="copyReview" onClick={() => nextRound(doc)}>
          另起一輪本地審閱
        </button>
      )}
    </div>
  )
}
async function copyReview(doc: Doc) {
  try {
    const r: Report = doc.review.submitted
      ? JSON.parse(doc.review.submitted)
      : await reportFor(doc, 'returned')
    await copy(prompt(r))
  } catch (e) {
    notify((e as Error).message)
  }
}
function SealDialog({ doc, kind, close }: { doc: Doc; kind: 'approved' | 'returned'; close: () => void }) {
  const [report, show] = useState<Report>(),
    [error, fail] = useState('')
  const approve = kind === 'approved',
    r = doc.review
  const elapsed = Math.max(0, Math.floor((Date.now() - r.started) / 1000))
  const hasty =
    approve &&
    doc.words >= 2000 &&
    elapsed < Math.min(90, doc.words / 80) &&
    Math.max(doc.progress, r.progress) < 90
  useEffect(() => {
    let active = true
    reportFor(doc, kind)
      .then((data) => {
        if (active) show(data)
      })
      .catch((e) => fail(e.message))
    return () => {
      active = false
    }
  }, [doc.revision, kind, r.notes])
  const action = approve ? w.confirm : w.send
  const remaining = r.notes.filter((n) => !n.resolved && n.seal !== 4).length
  async function confirm() {
    if (!report) return
    fail('')
    try {
      await submit(doc, report)
      close()
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <Modal
      title={w.summary}
      cls="decision"
      close={() => {
        if (!r.pending) close()
      }}
    >
      <div className="decisionTitle">
        <span>{approve ? w.approve : w.rejectStamp}</span>
        <div>
          <h3>{doc.title}</h3>
          <Byline doc={doc} />
        </div>
      </div>
      {report && (
        <div className="reportSummary">
          <span>
            {r.notes.length} {w.notes}
          </span>
          <span>{report.changes.length} 處親改</span>
          {report.cells.length > 0 && <span>{report.cells.length} 處單元格</span>}
        </div>
      )}
      <div className="decisionBody">
        {r.notes.map((n) => (
          <section key={n.id}>
            <b>
              {where(n)}　{n.seal === undefined ? w.notes : seals[n.seal][0]}
            </b>
            <blockquote>{n.quote}</blockquote>
            <p>{n.comment}</p>
            {n.context !== n.quote && (
              <details>
                <summary>隨附原文</summary>
                <pre>{n.context}</pre>
              </details>
            )}
          </section>
        ))}
        {report?.changes.map((c, i) => (
          <section key={i}>
            <b>
              L{c.line} → L{c.newLine}
            </b>
            {c.before && <pre className="before">− {c.before}</pre>}
            {c.after && <pre>+ {c.after}</pre>}
          </section>
        ))}
      </div>
      {hasty && (
        <p className="caution">
          {'此折 ' +
            doc.words.toLocaleString() +
            ' 字，展卷僅 ' +
            elapsed +
            ' 秒，尚未讀至卷末。仍要准奏嗎？'}
        </p>
      )}
      {approve && remaining > 0 && <p className="caution">{'尚有 ' + remaining + ' 條朱批待核。'}</p>}
      {r.notes.some((n) => n.reference === 'draft') && (
        <p className="decisionHint">Δ 表示批註時的親改稿行號，其餘為原稿行號。</p>
      )}
      {!approve && doc.local && doc.base !== r.basis && (
        <p className="caution">此前已手動保存的修改仍保留在磁盤上。</p>
      )}
      <p className="decisionHint">
        {approve
          ? doc.local
            ? '核對磁盤版本，保存親改內容。'
            : dirty(doc) && !r.reviewId
              ? '將下載修訂後的 Markdown 副本。'
              : '確認當前版本。'
          : '只提交批註和修改建議，原文件保持不動。'}
        {r.reviewId ? '呈遞方可讀取本次決定、朱批與差異。' : '僅在本地記錄，可複製意見。'}
      </p>
      {error && (
        <p role="alert" className="caution">
          {error}
        </p>
      )}
      <div className="decisionButtons">
        <button disabled={!!r.pending} onClick={close}>
          {approve ? w.back : w.cancel}
        </button>
        <button disabled={!report} onClick={() => report && void copy(prompt(report))}>
          <Copy />
          {w.copy}
        </button>
        <button
          className="stampAction"

          onClick={confirm}
          disabled={!report || !!r.pending || !!doc.conflict}
        >
          {approve ? <Check /> : <Undo2 />}
          {action}
        </button>
      </div>
    </Modal>
  )
}
export function ReviewActions({ doc }: { doc: Doc }) {
  const [kind, choose] = useState<'approved' | 'returned'>()
  function decide(k: 'approved' | 'returned') {
    if (doc.review.draft) {
      update(doc.id, { drawer: 'review' })
      notify('請先落批或取消當前草稿')
      return
    }
    if (k === 'returned' && !doc.review.notes.length && doc.review.basis === doc.rawContent) {
      const b =
        doc.blocks.find((b) => b.id === doc.section) || doc.blocks.find((b) => b.type !== 'frontmatter')
      if (b) annotate(doc, b)
      notify('寫下重擬的要求，再發回。')
      return
    }
    choose(k)
  }
  if (doc.review.state)
    return (
      <button className="verdict" onClick={() => update(doc.id, { drawer: 'review' })}>
        {doc.review.state === 'approved' ? w.approved : w.returned}
      </button>
    )
  return (
    <div className="stampGroup">
      <button
        disabled={doc.parseStatus !== 'ready'}
        className="sendBack"
        aria-label={w.send}
        title={w.send}
        onClick={() => decide('returned')}
      >
        <Undo2 />
        <span>{w.send}</span>
      </button>
      <button
        disabled={doc.parseStatus !== 'ready' || !doc.rawContent.trim()}
        className="approve"
        title={w.confirm}
        aria-label={w.confirm}
        onClick={() => decide('approved')}
      >
        {w.approve}
      </button>
      {kind && <SealDialog doc={doc} kind={kind} close={() => choose(undefined)} />}
    </div>
  )
}
export function Journal() {
  const { counts } = today()
  return (
    <>
      <span className="journalCount">
        <ScrollText />
        {w.today}　{w.count} {counts.reviewed} · {w.edits} {counts.edited} · {w.returns} {counts.returned}
      </span>
    </>
  )
}
