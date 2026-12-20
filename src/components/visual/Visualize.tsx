import { lazy, Suspense, useMemo, useState } from 'react'
import { ChartColumn, ChartSpline, Network } from 'lucide-react'
import { analyze } from '../../core/visual/table'
import { formula, type Formula } from '../../core/visual/formula'
import type { ExtractedTable, DocumentBlock } from '../../types/document'
import type { Nodes } from 'mdast'
import '../../styles/charts.css'

const ChartDialog = lazy(() => import('./ChartDialog'))
function mathIn(node: Nodes, result: Formula[]) {
  if (node.type === 'math' || node.type === 'inlineMath') {
    const found = formula(node.value)
    if (found) result.push(found)
  } else if ('children' in node) node.children.forEach((child) => mathIn(child, result))
}
export function FormulaButtons({ block }: { block: DocumentBlock }) {
  const formulas = useMemo(() => {
    const found: Formula[] = []
    mathIn(block.astNode, found)
    return found
  }, [block])
  const [opened, open] = useState<number>()
  if (!formulas.length) return null
  return (
    <div
      className="mathButtons viewOnly"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {formulas.map((item, index) => (
        <button
          type="button"
          key={index}
          className="subButton graphButton"
          title={item.tex}
          aria-label={'公式可視化 ' + (index + 1)}
          onClick={() => open(index)}
        >
          {item.kind === 'path' ? <Network /> : <ChartSpline />}可視化
          {formulas.length > 1 ? ' ' + (index + 1) : ''}
        </button>
      ))}
      {opened !== undefined && formulas[opened] && (
        <Suspense fallback={null}>
          <ChartDialog input={formulas[opened]} close={() => open(undefined)} />
        </Suspense>
      )}
    </div>
  )
}
export function ChartButton({ table }: { table: ExtractedTable }) {
  const data = useMemo(() => analyze(table), [table])
  const [open, toggle] = useState(false)
  if (!data) return null
  return (
    <div
      className="viewOnly graphTool"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        className="subButton graphButton"
        aria-label="表格可視化"
        title="表格可視化"
        onClick={() => toggle(true)}
      >
        <ChartColumn />
        可視化
      </button>
      {open && (
        <Suspense fallback={null}>
          <ChartDialog input={{ kind: 'table', title: table.title, data }} close={() => toggle(false)} />
        </Suspense>
      )}
    </div>
  )
}
