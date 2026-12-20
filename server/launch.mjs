import { spawn } from 'node:child_process'
export function openBrowser(url) {
  if (process.env.FOLIOMD_NO_OPEN === '1') return
  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', url]
      : process.platform === 'win32'
        ? ['explorer.exe', url]
        : ['xdg-open', url]
  const p = spawn(command, args, { detached: true, stdio: 'ignore' })
  p.on('error', () => console.error('請在瀏覽器中打開 ' + url))
  p.unref()
}
