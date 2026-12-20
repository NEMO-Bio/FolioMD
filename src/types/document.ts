import type { RootContent } from 'mdast'
export interface SourcePosition {
  startLine: number
  endLine: number
  startOffset: number
  endOffset: number
}
export type BlockType =
  | 'frontmatter'
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'blockquote'
  | 'table'
  | 'code'
  | 'math'
  | 'figure'
  | 'thematicBreak'
  | 'html'
  | 'unknown'
export interface DocumentBlock {
  id: string
  type: BlockType
  position: SourcePosition
  rawMarkdown: string
  astNode: RootContent
  html?: string
  callout?: string
  data?: string
  lang?: string
  meta?: string
  depth?: number
}
export interface ExtractedFigure {
  id: string
  blockId: string
  index: number
  src: string
  alt: string
  caption: string
  captionSource: 'figcaption' | 'adjacent_line' | 'title' | 'alt' | 'none'
  diagram?: string
}
export type Align = 'left' | 'center' | 'right' | null
export interface ExtractedTable {
  id: string
  blockId: string
  index: number
  title: string
  headers: string[]
  rows: string[][]
  alignments: Align[]
  html: string[][]
}
export type Heading = { depth: number; text: string; blockId: string }
export interface Parsed {
  blocks: DocumentBlock[]
  headings: Heading[]
  figures: ExtractedFigure[]
  tables: ExtractedTable[]
  words: number
}
export type Mode = 'read' | 'dev'
export type PageStyle = 'journal' | 'dev'
export function pageStyle(doc: TabDocument): PageStyle {
  return doc.mode === 'dev' ? 'dev' : 'journal'
}
export interface ReadingMark {
  id: string
  color: 'gold' | 'mint' | 'sky' | 'pink'
  parts: { blockId: string; from: number; to: number; text: string }[]
}
export interface TabDocument extends Parsed {
  review: import('../core/review').Review
  editTarget?: string
  reviewKey?: string
  previousReview?: { raw: string; report: string }
  groupId?: string
  mode: Mode
  marks: ReadingMark[]
  markKey?: string
  readingDrawer?: string

  id: string
  title: string
  filePath?: string
  local?: boolean
  base: string
  rawContent: string
  eol: string
  revision: number
  parseStatus: 'parsing' | 'ready' | 'error'
  assetMap: Record<string, string>
  date?: string
  ratio: number
  drawer: string
  scroll: number
  section: string
  progress: number
  history: string[]
  future: string[]
  conflict?: boolean
  sourceCursor?: number
  sourceScroll?: number
}
