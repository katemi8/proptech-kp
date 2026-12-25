export type NewsBadgeKind = 'announcement' | 'urgent' | 'event'

const BADGE_PREFIX = /^\[\[badge:(announcement|urgent|event)\]\]\n?/

export const NEWS_BADGE_OPTIONS: Array<{ id: NewsBadgeKind; label: string }> = [
  { id: 'announcement', label: 'Объявление' },
  { id: 'urgent', label: 'Срочно / Авария' },
  { id: 'event', label: 'Мероприятие' },
]

export function newsBadgeMeta(kind: NewsBadgeKind | null) {
  switch (kind) {
    case 'urgent':
      return { label: 'Срочно / Авария', className: 'bg-red-100 text-red-800' }
    case 'event':
      return { label: 'Мероприятие', className: 'bg-violet-100 text-violet-800' }
    case 'announcement':
    default:
      return { label: 'Объявление', className: 'bg-sky-100 text-sky-800' }
  }
}

export function parseNewsBody(raw: string): { kind: NewsBadgeKind | null; text: string } {
  const match = raw.match(BADGE_PREFIX)
  if (!match) return { kind: null, text: raw }
  return {
    kind: match[1] as NewsBadgeKind,
    text: raw.slice(match[0].length),
  }
}

export function encodeNewsBody(kind: NewsBadgeKind, text: string): string {
  return `[[badge:${kind}]]\n${text}`
}