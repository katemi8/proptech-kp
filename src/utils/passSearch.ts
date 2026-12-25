import type { GuestPass } from '../lib/types'
import { platesMatchSearch } from './validation'
import { residentDisplayName } from './whitelistLookup'

export function passMatchesUkSearch(
  pass: GuestPass,
  query: string,
  nameMap: Map<string, string>,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const owner = residentDisplayName(nameMap, pass.unit, pass.resident_phone).toLowerCase()
  if (owner.includes(q)) return true
  if (pass.comment?.toLowerCase().includes(q)) return true
  if (pass.is_taxi_or_courier && 'такси курьер'.includes(q)) return true
  return pass.plate_number ? platesMatchSearch(pass.plate_number, query) : false
}