import type { WhitelistResident } from '../lib/types'

export function residentDisplayName(
  map: Map<string, string>,
  unit: string,
  phone: string,
): string {
  return map.get(`${unit}|${phone}`) || '—'
}

export function buildWhitelistNameMap(rows: WhitelistResident[]): Map<string, string> {
  const map = new Map<string, string>()
  rows.forEach((row) => {
    map.set(`${row.unit}|${row.phone}`, row.full_name?.trim() || '')
  })
  return map
}