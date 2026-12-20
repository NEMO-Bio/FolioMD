// Standalone offline reader. No document content is interpolated into this script.
;(() => {
  const el = (tag, text = '') => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    return node
  }
  const bar = el('nav')
  bar.className = 'folioBar'
  const top = el('a', '冊頁')
  top.href = '#'
  bar.append(top)
  const headings = document.querySelectorAll('article :is(h1,h2,h3,h4)')
  if (headings.length) {
    const menu = el('details'),
      list = el('div')
    menu.append(el('summary', '綱要'), list)
    for (const h of headings) {
      const a = el('a', h.textContent)
      a.href = '#' + h.closest('[data-block]').id
      a.style.paddingLeft = Number(h.tagName[1]) * 10 + 'px'
      a.onclick = () => {
        menu.open = false
      }
      list.append(a)
    }
    bar.append(menu)
    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target)) menu.open = false
    })
  }
  const theme = el('button', '明暗')
  theme.onclick = () => {
    const d = document.documentElement.dataset
    d.theme = d.theme === 'dark' ? 'light' : 'dark'
  }
  bar.append(theme)
  document.body.prepend(bar)
  for (const table of document.querySelectorAll('.academic table')) {
    const body = table.tBodies[0]
    if (!body) continue
    const order = Array.from(body.rows)
    const cols = Array.from(table.querySelectorAll('thead th'))
    const compare = new Intl.Collator('zh-Hant', { numeric: true })
    let previous,
      dir = 0
    for (const [i, th] of cols.entries()) {
      const button = el('button')
      button.append(...th.childNodes)
      th.append(button)
      button.onclick = () => {
        dir = previous === th ? (dir === 1 ? -1 : dir === -1 ? 0 : 1) : 1
        previous = th
        cols.forEach((cell) => cell.removeAttribute('aria-sort'))
        const sorted = order.slice()
        if (dir) {
          th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending')
          const value = (r) => r.cells[i]?.textContent.trim() || ''
          const number = (x) => Number(x.replaceAll(',', '').replace(/%$/, ''))
          sorted.sort((a, b) => {
            const x = value(a),
              y = value(b)
            if (!x || !y) return Number(!x) - Number(!y)
            const diff = number(x) - number(y)
            return dir * (Number.isFinite(diff) ? diff : compare.compare(x, y))
          })
        }
        for (const r of sorted) body.append(r)
      }
    }
  }
  const dialog = el('dialog')
  dialog.className = 'folioZoom'
  dialog.setAttribute('aria-label', '查看原圖')
  dialog.onclick = () => dialog.close()
  document.body.append(dialog)
  for (const img of document.querySelectorAll('article img')) {
    img.tabIndex = 0
    img.onclick = () => {
      dialog.replaceChildren(img.cloneNode(true))
      dialog.showModal()
    }
    img.onkeydown = (e) => {
      if (e.key === 'Enter') img.click()
    }
  }
  for (const body of document.querySelectorAll('.codeBody')) {
    const wrapper = el('details')
    wrapper.open = body.textContent.split('\n').length <= 35
    body.before(wrapper)
    wrapper.append(el('summary', '代碼'), body)
  }
})()
