import type { ComponentType } from 'react'
import type {
  BlockType,
  DocumentBlock,
  ExtractedFigure,
  ExtractedTable,
  TabDocument,
} from '../../types/document'
import { ProseBlock } from '../../components/blocks/ProseBlock'
import { AcademicTable } from '../../components/blocks/AcademicTable'
import { CodeBlock } from '../../components/blocks/CodeBlock'
import { FigureBlock } from '../../components/blocks/FigureBlock'
import type { LucideIcon } from 'lucide-react'
export type Asset = ExtractedFigure | ExtractedTable
export interface BlockProps {
  doc: TabDocument
  block: DocumentBlock
  editing: boolean
  edit: () => void
  finish: (s?: string) => void
  show: (a: Asset) => void
}
export const BlockRendererRegistry = new Map<BlockType, ComponentType<BlockProps>>([
  ['paragraph', ProseBlock],
  ['heading', ProseBlock],
  ['list', ProseBlock],
  ['blockquote', ProseBlock],
  ['thematicBreak', ProseBlock],
  ['math', ProseBlock],
  ['code', CodeBlock],
  ['figure', FigureBlock],
  ['table', AcademicTable],
])
export interface PanelProps {
  doc: TabDocument
  jump: (id: string) => void
  show: (a: Asset) => void
}
interface Panel {
  label: string
  icon: LucideIcon
  render: ComponentType<PanelProps>
}
export const AssetExtractorRegistry = new Map<string, Panel>()
