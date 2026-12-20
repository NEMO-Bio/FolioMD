export const papers = [
  {
    id: 'celadon',
    name: '汝窯天青',
    use: '日常閱讀',
    motif: '折枝青瓶',
    stamp: '壹',
    dark: false,
    colors: {
      bg: '#FAFBF8',
      panel: '#EEF3EF',
      ink: '#202A28',
      primary: '#226561',
      seal: '#AC3D2D',
      mute: '#506560',
      border: '#DAE3DD',
      chrome: '#F5F7F3',
      bar: '#FDFEFC',
      rubric: '#AC3D2D',
      light: '#506560',
      'on-primary': '#FFFEFA',
      'syntax-number': '#83491F',
      'syntax-string': '#475D30',
      'syntax-keyword': '#634679',
    },
  },
  {
    id: 'cobalt',
    name: '瓷白青花',
    use: '技術文稿',
    motif: '纏枝蓮碗',
    stamp: '貳',
    dark: false,
    colors: {
      bg: '#FBFBFC',
      panel: '#EFF2F7',
      ink: '#222833',
      primary: '#234F94',
      seal: '#AD352D',
      mute: '#52627D',
      border: '#DEE3EB',
      chrome: '#F6F7FA',
      bar: '#FFFFFF',
      rubric: '#AD352D',
      light: '#52627D',
      'on-primary': '#FFFEFA',
      'syntax-number': '#83491F',
      'syntax-string': '#475D30',
      'syntax-keyword': '#634679',
    },
  },
  {
    id: 'lotus',
    name: '藕荷素絹',
    use: '隨筆摘頁',
    motif: '芙蓉初綻',
    stamp: '參',
    dark: false,
    colors: {
      bg: '#FDFBFA',
      panel: '#F6EFF2',
      ink: '#30262B',
      primary: '#744569',
      seal: '#A22E3F',
      mute: '#6C5665',
      border: '#E9DFE3',
      chrome: '#FAF6F6',
      bar: '#FFFDFC',
      rubric: '#A22E3F',
      light: '#6C5665',
      'on-primary': '#FFFEFA',
      'syntax-number': '#83491F',
      'syntax-string': '#475D30',
      'syntax-keyword': '#634679',
    },
  },
  {
    id: 'ochre',
    name: '淺絳秋山',
    use: '人文書稿',
    motif: '秋山摺扇',
    stamp: '肆',
    dark: false,
    colors: {
      bg: '#FDFBF5',
      panel: '#F7F1E5',
      ink: '#38291D',
      primary: '#775222',
      seal: '#A23021',
      mute: '#685745',
      border: '#E8E0D1',
      chrome: '#FAF6ED',
      bar: '#FFFDF8',
      rubric: '#A23021',
      light: '#685745',
      'on-primary': '#FFFEFA',
      'syntax-number': '#83491F',
      'syntax-string': '#475D30',
      'syntax-keyword': '#634679',
    },
  },
  {
    id: 'azurite',
    name: '石青遠岫',
    use: '夜間審閱',
    motif: '月下樓臺',
    stamp: '伍',
    dark: true,
    colors: {
      bg: '#181D20',
      panel: '#222B2F',
      ink: '#E1ECE8',
      primary: '#80D5BE',
      seal: '#B43D2D',
      mute: '#A9C0C3',
      border: '#353E42',
      chrome: '#1D2326',
      bar: '#272E32',
      rubric: '#FF9B86',
      light: '#A9C0C3',
      'on-primary': '#181D20',
      'syntax-number': '#E8B37D',
      'syntax-string': '#A3C798',
      'syntax-keyword': '#CEB2DF',
    },
  },
  {
    id: 'lacquer',
    name: '烏漆描金',
    use: '正式呈閱',
    motif: '雲中仙鶴',
    stamp: '陸',
    dark: true,
    colors: {
      bg: '#1C1A19',
      panel: '#292523',
      ink: '#F4E9D6',
      primary: '#D9B879',
      seal: '#B73D2A',
      mute: '#BFB2A8',
      border: '#413B35',
      chrome: '#211E1C',
      bar: '#302B28',
      rubric: '#FF9480',
      light: '#BFB2A8',
      'on-primary': '#1C1A19',
      'syntax-number': '#E8B37D',
      'syntax-string': '#A3C798',
      'syntax-keyword': '#CEB2DF',
    },
  },
  {
    id: 'xuan',
    name: '素宣松煙',
    use: '日間素紙',
    motif: '竹毫行墨',
    stamp: '柒',
    dark: false,
    colors: {
      bg: '#FCFAF5',
      panel: '#F3EFE6',
      ink: '#1F1E1C',
      primary: '#2E5955',
      seal: '#B63B2E',
      mute: '#6E6A61',
      border: '#E6DFD3',
      chrome: '#F8F5EE',
      bar: '#FFFDF9',
      rubric: '#B63B2E',
    },
  },
  {
    id: 'ink',
    name: '漆器徽墨',
    use: '夜間濃墨',
    motif: '硯池松煙',
    stamp: '捌',
    dark: true,
    colors: {
      bg: '#181817',
      panel: '#222220',
      ink: '#E8E4DA',
      primary: '#68A39B',
      seal: '#D65A4B',
      mute: '#ABA69D',
      border: '#373633',
      chrome: '#1D1D1B',
      bar: '#292826',
      rubric: '#E67D6D',
    },
  },
] as const

export type Paper = (typeof papers)[number]
export type PaperId = Paper['id']
export const roles = { bg: '紙色', panel: '側欄', ink: '正文', primary: '主色', rubric: '朱批' } as const
export const tones = Object.keys(roles) as (keyof typeof roles)[]
export function storedPaper(dark: boolean): Paper {
  const name = localStorage.getItem(dark ? 'folio:paper:dark' : 'folio:paper:light')
  return papers.find((p) => p.dark === dark && p.id === name) || (dark ? papers[7] : papers[6])
}
export function variables(p: Paper) {
  return Object.fromEntries(Object.entries(p.colors).map(([key, v]) => ['--' + key, v]))
}
// These rules travel with the self-contained HTML reader. Print stays ink on white.
export const paperSheet =
  '@media screen{' +
  papers

    .map((p) => {
      const mode = p.dark ? 'dark' : 'light'
      const css = Object.entries(variables(p))
        .map(([key, v]) => key + ':' + v)
        .join(';')
      return ':root[data-theme="' + mode + '"][data-paper-' + mode + '="' + p.id + '"]{' + css + '}'
    })
    .join('') +
  '}'
