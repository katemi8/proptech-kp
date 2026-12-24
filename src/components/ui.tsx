import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export const inputClass =
  'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none ring-pine-600 focus:ring-2'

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
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" className="max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-pine-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="inline-flex h-11 w-11 items-center justify-center">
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
