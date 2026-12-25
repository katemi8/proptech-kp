export type UserRole = 'uk' | 'resident'

export type Settlement = {
  id: string
  name: string
  invite_code: string
  uk_contacts: string
  uk_user_id: string | null
  created_at: string
}

export type SettlementPublic = {
  id: string
  name: string
  invite_code: string
  uk_contacts: string
}

export type WhitelistHit = {
  settlement_id: string
  settlement_name: string
  uk_contacts: string
  is_activated: boolean
  must_reactivate: boolean
}

export type SessionProfile = {
  role: UserRole
  email?: string
  phone?: string
  fullName?: string
  unit?: string
  settlementId: string
  settlementName: string
  ukContacts: string
}

export type WhitelistResident = {
  id: string
  settlement_id: string
  unit: string
  phone: string
  full_name: string | null
  is_activated: boolean
  must_reactivate?: boolean
  resident_user_id: string | null
  created_at: string
}

export type PermanentVehicle = {
  id: string
  settlement_id: string
  unit: string
  resident_phone: string
  plate_number: string
  model_comment: string | null
  created_at: string
}

export type GuestPassStatus = 'active' | 'used' | 'expired'

export type GuestPass = {
  id: string
  settlement_id: string
  unit: string
  resident_phone: string
  plate_number: string | null
  is_taxi_or_courier: boolean
  visit_date: string
  valid_until: string | null
  comment: string | null
  status: GuestPassStatus
  used_at: string | null
  override_reason: string | null
  created_at: string
}

export type NewsItem = {
  id: string
  settlement_id: string
  title: string
  content: string
  is_pinned: boolean
  created_at: string
}

export type TicketStatus = 'new' | 'in_progress' | 'done'

export type Ticket = {
  id: string
  settlement_id: string
  unit: string
  resident_phone: string
  category: string
  description: string
  photo_base64_or_url: string | null
  status: TicketStatus
  uk_comment: string | null
  uk_photo_base64_or_url: string | null
  created_at: string
  updated_at: string
  rating: number | null
  rating_comment: string | null
}

export type GateOverrideReason = 'Спецтранспорт' | 'Звонок жителя' | 'Сбой'

export const TICKET_CATEGORIES = ['Дороги/Снег', 'Освещение', 'КПП/Шлагбаум', 'Другое'] as const
export const OVERRIDE_REASONS: GateOverrideReason[] = ['Спецтранспорт', 'Звонок жителя', 'Сбой']
