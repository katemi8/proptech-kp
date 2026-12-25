import { X } from 'lucide-react'
import type { ReactNode } from 'react'

type LegalDocModalProps = {
  title: string
  children: ReactNode
  onClose: () => void
}

export function LegalDocModal({ title, children, onClose }: LegalDocModalProps) {
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center overflow-x-clip bg-black/40 p-3 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] min-w-0 flex-col overflow-hidden rounded-3xl bg-white p-4 shadow-xl sm:max-w-lg sm:p-5"
      >
        <div className="flex shrink-0 items-start justify-between gap-2">
          <h2 className="min-w-0 flex-1 break-words text-lg font-semibold text-pine-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="inline-flex h-11 w-11 items-center justify-center">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-3 min-h-0 overflow-y-auto text-sm whitespace-pre-wrap text-stone-600">{children}</div>
      </div>
    </div>
  )
}