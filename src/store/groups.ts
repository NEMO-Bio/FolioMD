import type { TabDocument } from '../types/document'
export type Group = { id: string; name: string; collapsed: boolean; hue: number }
export type Groups = Record<string, Group>
type State = { tabs: TabDocument[]; groups: Groups }
export type Drop = { id: string; zone: 'before' | 'after' | 'join' }
export const groupColors = [
  { hue: 184, label: '天青' },
  { hue: 258, label: '藍色' },
  { hue: 142, label: '綠色' },
  { hue: 295, label: '紫色' },
  { hue: 52, label: '橙色' },
  { hue: 352, label: '玫紅' },
  { hue: 213, label: '青色' },
]
export function makeGroup(groups: Groups, name?: string): Group {
  const existing = Object.values(groups)
  let n = 1
  while (existing.some((g) => g.name === '文檔組 ' + n)) n++
  return {
    id: crypto.randomUUID(),
    name: name || '文檔組 ' + n,
    collapsed: false,
    hue: (
      groupColors.find((c) => existing.every((g) => g.hue !== c.hue)) ??
      groupColors[existing.length % groupColors.length]
    ).hue,
  }
}
export function tidy(tabs: TabDocument[], groups: Groups) {
  const ids = new Set(tabs.map((t) => t.groupId))
  return { tabs, groups: Object.fromEntries(Object.entries(groups).filter(([id]) => ids.has(id))) }
}
export function ungroup(s: State, id: string) {
  return tidy(
    s.tabs.map((t) => (t.groupId === id ? { ...t, groupId: undefined } : t)),
    s.groups,
  )
}
export function detach(s: State, id: string) {
  const tab = s.tabs.find((t) => t.id === id)
  if (!tab?.groupId) return s
  const tabs = s.tabs.filter((t) => t.id !== id)
  const i = tabs.findLastIndex((t) => t.groupId === tab.groupId)
  tabs.splice(i < 0 ? s.tabs.indexOf(tab) : i + 1, 0, { ...tab, groupId: undefined })
  return tidy(tabs, s.groups)
}
// Sections of the tab strip are contiguous. Dropping on the edge of a group
// header reorders whole groups, while a tab can also move between group members.
export function move(s: State, from: string, drop: Drop) {
  const group = s.groups[from]
  const picked = s.tabs.filter((t) => (group ? t.groupId === from : t.id === from))
  if (
    !picked.length ||
    from === drop.id ||
    picked.some((t) => t.id === drop.id || (group && t.groupId === drop.id))
  )
    return s
  const rest = s.tabs.filter((t) => !picked.includes(t))
  const groups = { ...s.groups }
  if (drop.id === 'end')
    return tidy([...rest, ...picked.map((t) => (group ? t : { ...t, groupId: undefined }))], groups)
  const targetGroup = groups[drop.id]
  const target = rest.find((t) => (targetGroup ? t.groupId === drop.id : t.id === drop.id))
  if (!target) return s
  let id = target.groupId
  let index = rest.indexOf(target)
  if (drop.zone === 'join') {
    if (!id) {
      const g = makeGroup(groups)
      groups[g.id] = g
      id = g.id
      rest[index] = { ...target, groupId: id }
    }
    groups[id] = { ...groups[id], collapsed: false }
    index = targetGroup ? rest.findLastIndex((t) => t.groupId === id) + 1 : index + 1
  } else if ((targetGroup || group) && id) {
    index =
      drop.zone === 'before'
        ? rest.findIndex((t) => t.groupId === id)
        : rest.findLastIndex((t) => t.groupId === id) + 1
    id = undefined
  } else {
    if (drop.zone === 'after') index++
    if (id && rest[index]?.groupId !== rest[index - 1]?.groupId && picked[0].groupId !== id) id = undefined
  }
  rest.splice(index, 0, ...picked.map((t) => (group && drop.zone !== 'join' ? t : { ...t, groupId: id })))
  return tidy(rest, groups)
}
export function batchNames(paths: string[]) {
  const loose = paths.filter((path) => !path.includes('/')).length
  return paths.map((path) => (path.includes('/') ? path.split('/')[0] : loose >= 3 ? '' : undefined))
}
