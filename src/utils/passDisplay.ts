import type { GuestPass } from '../lib/types'
import { formatPlateDisplay } from './validation'

export function formatIsoDateRu(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  if (!year || !month || !day) return isoDate
  return `${day}.${month}.${year}`
}

export function passEndDate(pass: GuestPass): string {
  return pass.valid_until || pass.visit_date
}

export function formatPassSchedule(pass: GuestPass): string {
  const start = formatIsoDateRu(pass.visit_date)
  const endRaw = pass.valid_until
  if (endRaw && endRaw !== pass.visit_date) {
    return `Период: ${start} — ${formatIsoDateRu(endRaw)}`
  }
  return start
}

export function isPassRelevantForHome(pass: GuestPass, today: string): boolean {
  return passEndDate(pass) >= today
}

export function isPassCoversDate(pass: GuestPass, date: string): boolean {
  return pass.visit_date <= date && passEndDate(pass) >= date
}

export function isPassExpiredByDate(pass: GuestPass, today: string): boolean {
  return pass.status === 'expired' || (pass.status === 'active' && passEndDate(pass) < today)
}

export function addIsoDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export function passLabel(pass: GuestPass): string {
  return pass.is_taxi_or_courier ? 'Такси' : formatPlateDisplay(pass.plate_number)
}