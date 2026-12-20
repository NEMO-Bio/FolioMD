#!/usr/bin/env node
import { bridge, authorized, localToken, port, sign } from './bridge.mjs'
import { openBrowser } from './launch.mjs'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import websocket from '@fastify/websocket'
import chokidar from 'chokidar'
import { readFile, realpath, stat, readdir, writeFile, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { resolve, relative, sep, extname, join, dirname, basename, isAbsolute } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const markdown = /\.(md|markdown|mdown)$/i
const images = new Map(
  Object.entries({
    '.png': 'png',
    '.gif': 'gif',
    '.webp': 'webp',
    '.jpg': 'jpeg',
    '.jpeg': 'jpeg',
    '.svg': 'svg+xml',
    '.avif': 'avif',
    '.bmp': 'bmp',
  }),
)
const unsafe = (path) =>
  typeof path !== 'string' ||
  !path ||
  path.includes('\\') ||
  path.includes('\0') ||
  path.includes(':') ||
  path.split('/').some((part) => !part || part.startsWith('.') || part === 'node_modules')
const decoder = new TextDecoder('utf8', { fatal: true, ignoreBOM: true })
export async function server(directory, options = {}) {
  const token = options.token || (await localToken()),
    session = randomUUID()
  const app = Fastify({ bodyLimit: 64 * 1024 * 1024 })
  const root = directory ? await realpath(resolve(directory)) : null
  if (root && !(await stat(root)).isDirectory()) throw Error('請選擇文檔目錄')
  app.addHook('onRequest', async (req, reply) => {
    const origin = req.headers.origin,
      host = req.headers.host
    const port = req.raw.socket.localPort
    if (
      !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
      (origin && origin !== 'http://' + host)
    ) {
      return reply.code(403).send({ error: 'local only' })
    }
    reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY')
    if (req.routeOptions.url?.startsWith('/api/') || req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store').header('Cross-Origin-Resource-Policy', 'same-origin')
      const route = req.routeOptions.url || req.url.split('?')[0]
      if (route === '/api/probe') return
      if (route === '/api/intake' || route.startsWith('/api/reviews/')) {
        if (origin || !authorized(req, token)) return reply.code(403).send({})
        return
      }
      if (
        route === '/api/session' &&
        req.headers['sec-fetch-site'] === 'same-origin' &&
        req.headers['x-folio'] === 'local'
      )
        return
      if (route === '/api/events' && origin === 'http://' + host && req.headers.upgrade === 'websocket')
        return
      if (route === '/api/image' && req.headers['sec-fetch-site'] === 'same-origin') return
      if (
        req.headers['x-folio'] !== session &&
        !(!origin && authorized(req, token) && route !== '/api/decision')
      )
        return reply.code(403).send({})
    }
  })
  app.setErrorHandler((error, req, reply) =>
    reply.code(error.statusCode || 400).send({ error: '文件不可用' }),
  )
  await app.register(fastifyStatic, { root: fileURLToPath(new URL('../dist/', import.meta.url)) })
  const grants = new Map(),
    ids = new Map()
  app.get('/api/session', async () => ({ session, workspace: !!root }))
  await app.register(websocket)
  const standalone = chokidar.watch([], {
    ignoreInitial: true,
    followSymlinks: false,
    awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 35 },
  })
  standalone.on('error', () => {})
  app.addHook('onClose', async () => standalone.close())
  async function file(path, image = false) {
    if (unsafe(path) || !(image ? images.has(extname(path).toLowerCase()) : markdown.test(path)))
      throw Error()
    const [scope, id, ...parts] = path.split('/')
    const granted = scope === '@intake' ? grants.get(id) : null
    if (scope === '@intake' && (!granted || (!image && parts.join('/') !== basename(granted))))
      throw Error()
    const dir = granted ? dirname(granted) : root
    if (!dir) throw Error()
    const name = resolve(dir, granted ? parts.join('/') : path)
    if (!name.startsWith(dir.endsWith(sep) ? dir : dir + sep) || (await realpath(name)) !== name)
      throw Error()
    const info = await stat(name)
    if (!info.isFile() || info.nlink !== 1) throw Error()
    return { name, info }
  }
  async function grantFile(path, grant) {
    if (!isAbsolute(path) || !markdown.test(path) || path !== (await realpath(path))) throw Error()
    const rel = root ? relative(root, path).split(sep).join('/') : ''
    let filePath = rel
    if (!root || unsafe(rel)) {
      if (grant !== sign(token, 'file:' + path) || unsafe(basename(path))) throw Error()
      const st = await stat(path)
      if (!st.isFile() || st.nlink !== 1 || st.size > 8388608) throw Error()
      const id = ids.get(path) || randomUUID()
      if (!ids.has(path)) {
        if (ids.size >= 512) throw Error()
        grants.set(id, path)
        ids.set(path, id)
        standalone.add(path)
      }
      filePath = '@intake/' + id + '/' + basename(path)
    }
    const { name, info } = await file(filePath)
    if (info.size > 8388608) throw Error()
    return {
      filePath,
      raw: decoder.decode(await readFile(name)),
      date: info.mtime.toLocaleDateString('sv-SE'),
    }
  }
  async function list(dir = '') {
    const result = []
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      const path = dir ? dir + '/' + entry.name : entry.name
      if (unsafe(path) || entry.isSymbolicLink()) continue
      if (entry.isDirectory()) result.push(...(await list(path)))
      else if (entry.isFile() && markdown.test(path)) result.push(path)
    }
    return result
  }
  app.get('/api/list', async () =>
    root ? { files: (await list()).sort((a, b) => a.localeCompare(b)) } : {},
  )
  app.get('/api/file', async (req) => {
    const { name, info } = await file(req.query.path)
    return { raw: decoder.decode(await readFile(name)), date: info.mtime.toLocaleDateString('sv-SE') }
  })
  app.get('/api/image', async (req, reply) => {
    const { name } = await file(req.query.path, true)
    return reply
      .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
      .type('image/' + images.get(extname(name).toLowerCase()))
      .send(await readFile(name))
  })
  const writing = new Set()
  async function saveFile(path, base, raw) {
    if (typeof raw !== 'string' || typeof base !== 'string' || !raw.isWellFormed()) throw Error()
    const { name, info } = await file(path)
    if (writing.has(name)) return false
    if (base === raw) return Buffer.from(base).equals(await readFile(name))
    writing.add(name)
    const tmp = name + '.' + randomUUID() + '.tmp'
    try {
      await writeFile(tmp, raw, { flag: 'wx', mode: info.mode & 0o777, flush: true })
      if (!Buffer.from(base).equals(await readFile(name))) return false
      await rename(tmp, name)
      return true
    } finally {
      writing.delete(name)
      await unlink(tmp).catch(() => {})
    }
  }
  app.put('/api/file', async (req, reply) => {
    const { path, base, raw } = req.body
    if (!(await saveFile(path, base, raw))) return reply.code(409).send({})
    return { ok: true }
  })
  const broadcast = bridge(app, { token, session, grantFile, saveFile, openBrowser: options.openBrowser })
  standalone.on('all', (event, name) => {
    const id = ids.get(name)
    if (id) broadcast(event, '@intake/' + id + '/' + basename(name))
  })
  if (!root) return app
  const watcher = chokidar.watch(root, {
    ignoreInitial: true,
    usePolling: process.platform === 'darwin',
    interval: 160,
    followSymlinks: false,
    ignored: (p, st) =>
      p !== root &&
      (unsafe(relative(root, p).split(sep).join('/')) || (!!st?.isFile() && !markdown.test(p))),
    awaitWriteFinish: { stabilityThreshold: 90, pollInterval: 30 },
  })
  watcher.on('error', (e) => console.warn('監聽異常', e.message))
  watcher.on('all', (event, p) => {
    const path = relative(root, p).split(sep).join('/')
    if (unsafe(path) || !markdown.test(path)) return
    broadcast(event, path)
  })
  app.addHook('onClose', async () => watcher.close())
  return app
}
if (process.argv[1] && pathToFileURL(await realpath(process.argv[1])).href === import.meta.url) {
  const app = await server(process.argv[2], { openBrowser })
  const url = await app.listen({ host: '127.0.0.1', port: port })
  console.log('冊頁  ' + url + '   ' + (process.argv[2] ? resolve(process.argv[2]) : '瀏覽器模式'))
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close())
}
