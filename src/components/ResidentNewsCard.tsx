import type { NewsItem } from '../lib/types'
import { StatusBadge } from './ui'
import { formatNewsDateTime } from '../utils/validation'
import { parseNewsBody } from '../utils/newsBadge'

type ResidentNewsCardProps = {
  item: NewsItem
  compact?: boolean
  onOpen?: (item: NewsItem) => void
}

export function ResidentNewsCard({ item, compact = false, onOpen }: ResidentNewsCardProps) {
  const { text } = parseNewsBody(item.content)

  return (
    <button
      type="button"
      onClick={() => onOpen?.(item)}
      className={`w-full min-w-0 rounded-xl border border-stone-200 px-3 py-2.5 text-left transition hover:border-pine-300 ${
        item.is_pinned ? 'border-pine-200 bg-pine-50' : 'bg-white'
      }`}
    >
      {item.is_pinned && (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="green">Закреплено</StatusBadge>
        </div>
      )}
      <h2
        className={`break-words text-base font-semibold leading-snug text-pine-900 ${item.is_pinned ? 'mt-1' : ''}`}
      >
        {item.title}
      </h2>
      <p className="mt-0.5 text-xs text-stone-500">{formatNewsDateTime(item.created_at)}</p>
      <p className={`mt-1.5 break-words text-sm text-stone-700 ${compact ? 'line-clamp-2' : 'whitespace-pre-wrap'}`}>
        {text}
      </p>
    </button>
  )
}