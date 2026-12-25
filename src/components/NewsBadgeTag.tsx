import { newsBadgeMeta, type NewsBadgeKind } from '../utils/newsBadge'

export function NewsBadgeTag({ kind }: { kind: NewsBadgeKind | null }) {
  const badge = newsBadgeMeta(kind)
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${badge.className}`}>{badge.label}</span>
}