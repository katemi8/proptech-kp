import type { NewsItem } from '../lib/types'
import { Modal } from './ui'
import { formatNewsDateTime } from '../utils/validation'
import { newsBadgeMeta, parseNewsBody } from '../utils/newsBadge'

export function NewsDetailModal({ item, onClose }: { item: NewsItem; onClose: () => void }) {
  const { kind, text } = parseNewsBody(item.content)
  const badge = newsBadgeMeta(kind)

  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
          {item.is_pinned && <span className="text-xs font-medium text-pine-700">Закреплено</span>}
        </div>
        <p className="text-sm text-stone-500">{formatNewsDateTime(item.created_at)}</p>
        <p className="whitespace-pre-wrap text-sm text-stone-800">{text}</p>
        <button
          type="button"
          className="min-h-11 w-full rounded-xl border border-stone-300 py-2.5 font-medium text-stone-800"
          onClick={onClose}
        >
          Закрыть
        </button>
      </div>
    </Modal>
  )
}