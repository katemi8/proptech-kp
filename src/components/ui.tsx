import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export const inputClass =
  'mt-1 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none ring-pine-600 focus:ring-2 sm:text-sm'

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center overflow-x-clip bg-black/40 p-3 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="box-border max-h-[90dvh] w-full max-w-[calc(100vw-1.5rem)] min-w-0 overflow-y-auto overflow-x-hidden rounded-3xl bg-white p-4 shadow-xl sm:max-w-lg sm:p-5"
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <h2 className="min-w-0 flex-1 break-words text-lg font-semibold text-pine-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function StatusBadge({
  children,
  tone,
}: {
  children: ReactNode
  tone: 'green' | 'amber' | 'red' | 'stone' | 'blue'
}) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-800',
    amber: 'bg-amber-50 text-amber-800',
    red: 'bg-red-50 text-red-800',
    stone: 'bg-stone-100 text-stone-700',
    blue: 'bg-sky-50 text-sky-800',
  }
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export function passStatusLabel(status: string): { text: string; tone: 'green' | 'amber' | 'red' | 'stone' } {
  if (status === 'used') return { text: 'Проехал', tone: 'stone' }
  if (status === 'expired') return { text: 'Истёк', tone: 'red' }
  return { text: 'Активен', tone: 'green' }
}

export function ticketStatusLabel(status: string): { text: string; tone: 'green' | 'amber' | 'blue' } {
  if (status === 'done') return { text: 'Выполнена', tone: 'green' }
  if (status === 'in_progress') return { text: 'В работе', tone: 'amber' }
  return { text: 'Новая', tone: 'blue' }
}
