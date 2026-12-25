import type { Ticket } from '../lib/types'

export function ticketsTabSeenKey(settlementId: string, phone: string) {
  return `proptech.ticketsTabSeen.${settlementId}.${phone}`
}

export function readTicketsTabSeenAt(settlementId: string, phone: string): string | null {
  return localStorage.getItem(ticketsTabSeenKey(settlementId, phone))
}

export function markTicketsTabSeen(settlementId: string, phone: string) {
  localStorage.setItem(ticketsTabSeenKey(settlementId, phone), new Date().toISOString())
}

export function wasTicketUpdatedByUk(ticket: Ticket, seenAtIso: string | null): boolean {
  const updatedAt = ticket.updated_at || ticket.created_at
  const updatedMs = Date.parse(updatedAt)
  const seenMs = seenAtIso ? Date.parse(seenAtIso) : 0
  if (Number.isNaN(updatedMs) || updatedMs <= seenMs) return false
  if (ticket.status !== 'new') return true
  if (ticket.uk_comment || ticket.uk_photo_base64_or_url) return true
  const createdMs = Date.parse(ticket.created_at)
  return !Number.isNaN(createdMs) && updatedMs > createdMs + 500
}

export function hasUnreadUkTicketUpdates(tickets: Ticket[], settlementId: string, phone: string): boolean {
  const seenAt = readTicketsTabSeenAt(settlementId, phone)
  return tickets.some((ticket) => wasTicketUpdatedByUk(ticket, seenAt))
}