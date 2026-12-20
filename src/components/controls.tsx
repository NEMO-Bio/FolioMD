import type { ButtonHTMLAttributes, ReactNode } from 'react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
export function Icon({
  label,
  className = '',
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" className={'icon ' + className} aria-label={label} title={label} {...p}>
      {children}
    </button>
  )
}
export function Menu({
  trigger,
  children,
  align = 'end',
}: {
  trigger: ReactNode
  children: ReactNode
  align?: 'end' | 'start'
}) {
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="menu"
          sideOffset={6}
          align={align}
          collisionPadding={8}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {children}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}
export const Item = Dropdown.Item
export function Modal({
  title,
  children,
  close,
  cls = '',
}: {
  title: string
  children: ReactNode
  close: () => void
  cls?: string
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className={'modal ' + cls} aria-describedby={undefined}>
          <div className="modalTitle">
            <Dialog.Title>{title}</Dialog.Title>
            <Icon label="關閉" onClick={close}>
              <X />
            </Icon>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
