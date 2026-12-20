import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { realpath } from 'node:fs/promises'
import { resolve, relative, sep, isAbsolute } from 'node:path'
import { localToken, port, sign } from './bridge.mjs'
const url = 'http://127.0.0.1:' + port
async function check(token) {
  const nonce = randomUUID()
  let r
  try {
    r = await fetch(url + '/api/probe?nonce=' + nonce, {
      redirect: 'error',
      signal: AbortSignal.timeout(1500),
    })
  } catch {
    return false
  }
  if ((await r.json().catch(() => ({}))).signature !== sign(token, 'probe:' + nonce))
    throw Error('此端口上的服務無法驗證，請檢查 FOLIOMD_PORT 與本地憑證')
  return true
}
export async function connect(start = true) {
  const token = await localToken()
  if (!(await check(token))) {
    if (!start) throw Error('冊頁未運行')
    const p = spawn(process.execPath, [fileURLToPath(new URL('index.mjs', import.meta.url))], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      detached: true,
      stdio: 'ignore',
    })
    p.unref()
    for (let i = 0; !(await check(token)); i++) {
      if (i > 60) throw Error('本地服務啓動失敗')
      await sleep(100)
    }
  }
  async function request(route, body, signal) {
    const res = await fetch(url + '/api/' + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal,
    })
    const result = await res.json()
    if (!res.ok) throw Error(result.error || '請求被拒絕')
    return result
  }
  return {
    url,
    async present(input, root) {
      if (input.filePath) {
        const candidate = resolve(root || process.cwd(), input.filePath)
        const filePath = await realpath(candidate)
        if (root) {
          const rel = relative(root, filePath)
          if (
            filePath !== candidate ||
            isAbsolute(rel) ||
            rel.split(sep).some((s) => s.startsWith('.') || s === 'node_modules')
          )
            throw Error('僅允許打開授權目錄內的 Markdown 文件')
        }
        input = { ...input, filePath, grant: sign(token, 'file:' + filePath) }
      }
      return request('intake', input)
    },
    async review(id, seconds = 0, signal) {
      const until = Date.now() + seconds * 1000
      for (;;) {
        const r = await request('reviews/' + encodeURIComponent(id), undefined, signal)
        if (!['queued', 'opened'].includes(r.status) || Date.now() >= until) return r
        await sleep(450, undefined, { signal })
      }
    },
  }
}
