import { createContext, useContext } from 'react'
import { GalleryVerticalEnd } from 'lucide-react'
export const ShareContext = createContext<(id: string) => void>(() => {})
export function ShareButton({ id, label }: { id: string; label: string }) {
  const open = useContext(ShareContext)
  return (
    <button
      type="button"
      className="subButton shareAsset viewOnly"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        open(id)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <GalleryVerticalEnd />
      <span>摘頁</span>
    </button>
  )
}
