import type { NewsItem } from '../lib/types'
import { formatNewsDateTime } from '../utils/validation'
import { newsBadgeMeta, parseNewsBody } from '../utils/newsBadge'

type ResidentNewsCardProps = {
  item: NewsItem
  compact?: boolean
  onOpen?: (item: NewsItem) => void
}

export function ResidentNewsCard({ item, compact = false, onOpen }: ResidentNewsCardProps) {
  const { kind, text } = parseNewsBody(item.content)
  const badge = newsBadgeMeta(kind)

  return (
    <button
      type="button"
      onClick={() => onOpen?.(item)}
      className={`w-full rounded-xl border border-stone-200 px-3 py-2.5 text-left transition hover:border-pine-300 ${
        item.is_pinned ? 'border-pine-200 bg-pine-50' : 'bg-white'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
        {item.is_pinned && <span className="text-xs font-medium text-pine-700">Закреплено</span>}
      </div>
      <h2 className="mt-1 text-base font-semibold leading-snug text-pine-900">{item.title}</h2>
      <p className="mt-0.5 text-xs text-stone-500">{formatNewsDateTime(item.created_at)}</p>
      <p className={`mt-1.5 text-sm text-stone-700 ${compact ? 'line-clamp-2' : 'whitespace-pre-wrap'}`}>{text}</p>
    </button>
  )
}