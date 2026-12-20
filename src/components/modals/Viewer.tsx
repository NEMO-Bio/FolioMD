import { ChartButton } from '../visual/Visualize'
import { useState, useRef } from 'react'
import { Download, LocateFixed, Plus, Minus, RotateCcw } from 'lucide-react'
import type { Asset, PanelProps } from '../../core/plugins/registry'
import { TableView, TableCopy } from '../blocks/AcademicTable'
import { Caption, usePicture } from '../blocks/FigureBlock'
import { Modal, Icon } from '../controls'
import type { ExtractedFigure, TabDocument } from '../../types/document'
import { download, notify } from '../../store/workspace'
function Lightbox({ doc, f }: { doc: TabDocument; f: ExtractedFigure }) {
  const { src, error } = usePicture(doc, f)
  const [scale, zoom] = useState(1),
    [offset, move] = useState([0, 0])
  const origin = useRef<number[]>([])
  const adjust = (s: number) => zoom(Math.min(8, Math.max(0.2, s)))
  async function save() {
    try {
      const blob = await (await fetch(src)).blob()
      const url = URL.createObjectURL(blob)
      download(
        url,
        f.diagram
          ? 'Mermaid-' + f.index + '.svg'
          : f.src.split('/').at(-1)?.split('?')[0].slice(0, 100) || 'figure-' + f.index,
      )
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      notify('無法下載此圖片，請檢查來源權限')
    }
  }
  return (
    <>
      <div
        className="lightbox"
        onWheel={(e) => adjust(scale * (e.deltaY < 0 ? 1.13 : 1 / 1.13))}
        onPointerDown={(e) => {
          origin.current = [e.clientX - offset[0], e.clientY - offset[1]]
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            move([e.clientX - origin.current[0], e.clientY - origin.current[1]])
        }}
      >
        {error
          ? '未能打開圖片'
          : src && (
              <img
                draggable={false}
                style={{
                  transform: 'translate(' + offset[0] + 'px,' + offset[1] + 'px) scale(' + scale + ')',
                }}
                src={src}
                alt={f.alt}
              />
            )}
      </div>
      <div className="fullcaption">
        <Caption f={f} />
      </div>
      <div className="modalTools">
        <Icon label="縮小" onClick={() => adjust(scale / 1.2)}>
          <Minus />
        </Icon>
        {Math.round(scale * 100)}%
        <Icon label="放大" onClick={() => adjust(scale * 1.2)}>
          <Plus />
        </Icon>
        <Icon
          label="重置"
          onClick={() => {
            zoom(1)
            move([0, 0])
          }}
        >
          <RotateCcw />
        </Icon>
        <button className="subButton" disabled={!src} onClick={save}>
          <Download />
          下載
        </button>
      </div>
    </>
  )
}
export function Viewer({
  asset: a,
  doc,
  jump,
  close,
}: {
  asset: Asset
  doc: TabDocument
  jump: PanelProps['jump']
  close: () => void
}) {
  const table = 'rows' in a
  return (
    <Modal
      title={table ? a.title : '圖 ' + a.index + ' / ' + doc.figures.length}
      close={close}
      cls={table ? 'tableModal' : 'figureModal'}
    >
      {table ? (
        <>
          <TableView table={a} />
          <div className="modalTools">
            <TableCopy table={a} raw={doc.blocks.find((b) => b.id === a.blockId)?.rawMarkdown || ''} />
            <ChartButton table={a} />
          </div>
        </>
      ) : (
        <Lightbox f={a} doc={doc} />
      )}
      <button
        className="subButton locate"
        onClick={() => {
          close()
          requestAnimationFrame(() => jump(a.blockId))
        }}
      >
        <LocateFixed />
        定位到正文
      </button>
    </Modal>
  )
}
