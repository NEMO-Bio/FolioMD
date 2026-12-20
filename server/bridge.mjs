import { randomBytes, createHash, createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'
import { z } from 'zod'
export const port = Number(process.env.FOLIOMD_PORT || process.env.PORT || 4320)
export const digest = (raw) => createHash('sha256').update(raw).digest('hex')
export const sign = (token, data) => createHmac('sha256', token).update(data).digest('hex')
export async function localToken() {
  const dir = process.env.FOLIOMD_HOME || join(homedir(), '.foliomd')
  const path = join(dir, 'token')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await writeFile(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  const info = await lstat(path)
  if (!info.isFile() || info.nlink !== 1 || (process.platform !== 'win32' && info.mode & 0o077))
    throw Error('請檢查冊頁 token 文件權限')
  const token = (await readFile(path, 'utf8')).trim()
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('冊頁 token 不可用')
  return token
}
export function authorized(req, token) {
  const value = Buffer.from(req.headers.authorization || '')
  const want = Buffer.from('Bearer ' + token)
  return value.length === want.length && timingSafeEqual(value, want)
}
const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\p{C}]+$/u)
const schema = z
  .object({
    source: z.enum(['cli', 'mcp', 'os-open', 'script']).default('script'),
    title: label.optional(),
    sender: label.optional(),
    group: label.optional(),
    content: z.string().optional(),
    filePath: z.string().min(1).max(4096).optional(),
    focus: z.boolean().default(true),
    grant: z.string().optional(),
  })
  .strict()
  .refine((v) => (v.filePath !== undefined) !== (v.content !== undefined))
const decision = z.object({
  status: z.enum(['approved', 'returned']),
  instruction: z.string().max(400),
  title: label,
  baseVersion: z.string().length(64),
  version: z.string().length(64),
  changes: z.array(
    z.object({ line: z.number().int(), newLine: z.number().int(), before: z.string(), after: z.string() }),
  ),
  cells: z.array(
    z.object({
      table: z.string(),
      row: z.string(),
      column: z.string(),
      before: z.string(),
      after: z.string(),
    }),
  ),
  comments: z.array(
    z.object({
      line: z.number().int().positive(),
      endLine: z.number().int().positive(),
      reference: z.enum(['original', 'draft']).default('original'),
      section: z.string(),
      quote: z.string(),
      comment: z.string(),
      kind: z.string(),
      context: z.string(),
      resolved: z.boolean(),
    }),
  ),
})
export function bridge(app, { token, session, grantFile, openBrowser, saveFile }) {
  const tasks = new Map(),
    clients = new Map()
  let active,
    opening = false
  // Only the receiving window gets document content. Retain until acknowledged.
  function route(task) {
    if (task.client || !task.payload) return
    const ws = Array.from(clients).find(([, c]) => c.has(task.documentId))?.[0] ?? active
    if (!ws || ws.readyState !== 1) return
    task.client = ws
    ws.send(JSON.stringify({ event: 'tab:open', payload: task.payload }))
  }
  app.get('/api/events', { websocket: true }, (ws) => {
    ws.on('message', (data) => {
      try {
        if (data.length > 100000) return ws.close()
        const msg = JSON.parse(data.toString())
        if (!clients.has(ws) && msg.session !== session) return ws.close(1008)
        if (msg.event === 'ready') {
          clients.set(ws, new Set(msg.documents))
          if (msg.focus || !active) active = ws
          for (const task of tasks.values()) route(task)
        } else if (msg.event === 'ack') {
          const t = tasks.get(msg.reviewId)
          if (!t || t.client !== ws) return
          t.status = msg.conflict ? 'conflict' : 'opened'
          t.payload = undefined
          t.client = undefined
          if (!msg.conflict) {
            clients.get(ws).add(t.documentId)
            for (const other of tasks.values()) {
              if (
                other !== t &&
                other.documentId === t.documentId &&
                !other.result &&
                other.created <= t.created
              )
                other.status = 'conflict'
            }
          }
        }
      } catch {
        ws.close(1008)
      }
    })
    ws.on('close', () => {
      clients.delete(ws)
      if (active === ws) active = Array.from(clients.keys()).at(-1)
      for (const t of tasks.values())
        if (t.client === ws) {
          t.client = undefined
          route(t)
        }
    })
  })
  const broadcast = (event, path) => {
    for (const ws of clients.keys()) if (ws.readyState === 1) ws.send(JSON.stringify({ event, path }))
  }
  app.get('/api/probe', async (req) => ({
    signature: sign(token, 'probe:' + String(req.query.nonce).slice(0, 64)),
  }))
  const expire = () => {
    for (const [key, t] of tasks) if (Date.now() - t.created > 86400000) tasks.delete(key)
  }
  const clock = setInterval(expire, 300000)
  clock.unref()
  app.addHook('onClose', async () => clearInterval(clock))
  app.post('/api/intake', { bodyLimit: 9 * 1024 * 1024 }, async (req, reply) => {
    const input = schema.parse(req.body)
    const { filePath, raw, date } = input.filePath
      ? await grantFile(input.filePath, input.grant)
      : { raw: input.content }
    if (!raw.isWellFormed() || Buffer.byteLength(raw) > 8 * 1024 * 1024)
      return reply.code(413).send({ error: '文稿超過 8 MiB' })
    const documentId = filePath ? digest(filePath) : randomUUID()
    const baseVersion = digest(raw)
    const old = Array.from(tasks.values()).find(
      (t) =>
        t.documentId === documentId &&
        t.baseVersion === baseVersion &&
        !t.result &&
        t.status !== 'conflict',
    )
    if (!old && (tasks.size >= 512 || Array.from(tasks.values()).filter((t) => t.payload).length >= 16))
      return reply.code(429).send({ error: '待接收文稿過多' })
    const reviewId = old?.reviewId || randomUUID()
    const name = input.title || (filePath ? basename(filePath) : raw.match(/^#[ \t]+(.+)$/m)?.[1])
    const title =
      (name || '')
        .replace(/[\p{C}/\\]/gu, ' ')
        .trim()
        .slice(0, 155)
        .toWellFormed() || '臨時文稿'
    const payload = {
      reviewId,
      documentId,
      baseVersion,
      filePath,
      raw,
      date,
      title: /\.(md|markdown|mdown)$/i.test(title) ? title : title + '.md',
      sender: input.sender || { cli: '終端', mcp: 'MCP', script: '腳本', 'os-open': '訪達' }[input.source],
      focus: input.focus,
      group: input.group,
    }
    const task = old || {
      documentId,
      baseVersion,
      reviewId,
      created: Date.now(),
      filePath,
      status: 'queued',
    }
    task.payload = payload
    tasks.set(reviewId, task)
    route(task)
    if (!task.client && !opening && openBrowser) {
      opening = true
      openBrowser('http://127.0.0.1:' + req.raw.socket.localPort)
      setTimeout(() => {
        opening = false
      }, 4500).unref()
    }
    return { reviewId, documentId, baseVersion, status: task.status }
  })
  app.get('/api/reviews/:id', async (req, reply) => {
    const task = tasks.get(req.params.id)
    if (!task) return reply.code(404).send({ error: '未找到審閱或已過期' })
    return (
      task.result || {
        reviewId: task.reviewId,
        status: task.status,
        revision: 0,
        baseVersion: task.baseVersion,
      }
    )
  })
  app.post('/api/decision', async (req, reply) => {
    const { reviewId, raw, base } = req.body
    const report = decision.parse(req.body.report)
    const t = tasks.get(reviewId)
    if (!t || t.status === 'conflict') return reply.code(410).send({ error: '審閱已失效，請重新呈遞' })
    if (t.result && t.submission && t.submission === req.body.submission)
      return { ok: true, revision: t.result.revision }
    if (
      t.lock ||
      t.baseVersion !== report.baseVersion ||
      t.result ||
      (raw !== undefined && digest(raw) !== report.version)
    )
      return reply.code(409).send({})
    t.lock = true
    try {
      const written = report.status === 'approved' && !!t.filePath
      if (written) {
        if (typeof raw !== 'string' || typeof base !== 'string') throw Error()
        if (!(await saveFile(t.filePath, base, raw))) return reply.code(409).send({})
      }
      t.result = { ...report, reviewId, revision: 1, written, submittedAt: new Date().toISOString() }
      t.submission = req.body.submission
      return { ok: true, revision: 1 }
    } finally {
      t.lock = false
    }
  })
  return broadcast
}
