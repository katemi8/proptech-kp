import type { NewsItem } from '../lib/types'
import { Modal, StatusBadge } from './ui'
import { formatNewsDateTime } from '../utils/validation'
import { parseNewsBody } from '../utils/newsBadge'

export function NewsDetailModal({ item, onClose }: { item: NewsItem; onClose: () => void }) {
  const { text } = parseNewsBody(item.content)

  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="space-y-3">
        {item.is_pinned && <StatusBadge tone="green">Закреплено</StatusBadge>}
        <p className="text-sm text-stone-500">{formatNewsDateTime(item.created_at)}</p>
        <p className="break-words whitespace-pre-wrap text-base text-stone-800 sm:text-sm">{text}</p>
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