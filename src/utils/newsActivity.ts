import type { NewsItem } from '../lib/types'

export function newsTabSeenKey(settlementId: string) {
  return `proptech.newsTabSeen.${settlementId}`
}

export function readNewsTabSeenAt(settlementId: string): string | null {
  return localStorage.getItem(newsTabSeenKey(settlementId))
}

export function markNewsTabSeen(settlementId: string) {
  localStorage.setItem(newsTabSeenKey(settlementId), new Date().toISOString())
}

export function hasUnreadNews(items: NewsItem[], settlementId: string): boolean {
  const seenAt = readNewsTabSeenAt(settlementId)
  const seenMs = seenAt ? Date.parse(seenAt) : 0
  return items.some((item) => {
    const createdMs = Date.parse(item.created_at)
    return !Number.isNaN(createdMs) && createdMs > seenMs
  })
}