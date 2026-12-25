import { requireSupabase } from './supabase'
import type {
  GateOverrideReason,
  GuestPass,
  NewsItem,
  PermanentVehicle,
  Ticket,
  TicketStatus,
  WhitelistResident,
} from './types'
import { toUserError } from './authApi'
import {
  AUTO_WELCOME_NEWS_BODY,
  AUTO_WELCOME_NEWS_TITLE,
  communityServiceUrl,
  isTestSosnaSettlement,
} from '../utils/ukOnboarding'
import { encodeNewsBody } from '../utils/newsBadge'
import { withTimeout } from '../utils/withTimeout'

function fail(error: { message?: string } | null, fallback: string): never {
  throw new Error(toUserError(error?.message || fallback, fallback))
}

export function todayIsoDate(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function makeInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return code
}

export function communityInviteUrl(settlementId: string): string {
  return communityServiceUrl(settlementId)
}

export async function expireStalePasses(settlementId: string) {
  try {
    const supabase = requireSupabase()
    const today = todayIsoDate()
    const { error } = await withTimeout(
      supabase.rpc('expire_stale_guest_passes', { p_settlement_id: settlementId }),
      4000,
      'expire_stale_guest_passes',
    )
    if (!error) return

    const { data: rows } = await withTimeout(
      supabase
        .from('guest_passes')
        .select('id, visit_date, valid_until')
        .eq('settlement_id', settlementId)
        .eq('status', 'active'),
      4000,
      'guest_passes',
    )

    const staleIds = (rows ?? [])
      .filter((row) => {
        const end =
          row && typeof row === 'object' && 'valid_until' in row && row.valid_until
            ? String(row.valid_until)
            : String(row.visit_date)
        return end < today
      })
      .map((row) => row.id)

    if (staleIds.length === 0) return
    await supabase.from('guest_passes').update({ status: 'expired' }).in('id', staleIds)
  } catch {
    // Не блокируем загрузку списков, если авто-истечение недоступно
  }
}

export async function createSettlement(name: string, ukContacts: string) {
  const supabase = requireSupabase()
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) throw new Error('Нужна сессия УК')

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const invite = makeInviteCode()
    const { data, error } = await supabase
      .from('settlements')
      .insert({
        name,
        uk_contacts: ukContacts,
        invite_code: invite,
        uk_user_id: userId,
      })
      .select('id, name, invite_code, uk_contacts')
      .single()
    if (!error && data) {
      await createNews(
        data.id,
        AUTO_WELCOME_NEWS_TITLE,
        encodeNewsBody(AUTO_WELCOME_NEWS_BODY),
        true,
      )
      return data
    }
    if (error && !/duplicate|unique/i.test(error.message)) fail(error, 'Не удалось создать сообщество')
  }
  throw new Error('Не удалось создать сообщество')
}

export async function updateSettlement(settlementId: string, name: string, ukContacts: string) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('settlements')
    .update({ name, uk_contacts: ukContacts })
    .eq('id', settlementId)
    .select('id')
    .single()
  if (error) fail(error, 'Не удалось обновить сообщество')
  if (!data) throw new Error('Не удалось обновить сообщество')
}

export async function deleteSettlement(settlementId: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('delete_uk_settlement', { p_settlement_id: settlementId })
  if (error) {
    const raw = error.message || ''
    if (error.code === '42883' || /delete_uk_settlement/i.test(raw)) {
      throw new Error(
        'В Supabase нет функции delete_uk_settlement. Выполните supabase/patch-settlement-delete-policy.sql в SQL Editor.',
      )
    }
    if (/единственное сообщество/i.test(raw)) {
      throw new Error('Нельзя удалить единственное сообщество')
    }
    fail(error, 'Не удалось удалить сообщество')
  }
}

export async function fetchWhitelist(settlementId: string): Promise<WhitelistResident[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('whitelist_residents')
    .select('*')
    .eq('settlement_id', settlementId)
    .order('unit')
  if (error) fail(error, 'Не удалось загрузить жителей')
  return (data ?? []) as WhitelistResident[]
}

export async function deleteWhitelistResident(settlementId: string, whitelistId: string) {
  const supabase = requireSupabase()
  const { error } = await supabase
    .from('whitelist_residents')
    .delete()
    .eq('id', whitelistId)
    .eq('settlement_id', settlementId)
  if (error) fail(error, 'Не удалось удалить жителя')
}

export async function addWhitelistResident(
  settlementId: string,
  unit: string,
  phone: string,
  fullName: string,
) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('whitelist_residents').upsert(
    {
      settlement_id: settlementId,
      unit,
      phone,
      full_name: fullName || null,
    },
    { onConflict: 'settlement_id,phone' },
  )
  if (error) fail(error, 'Не удалось добавить жителя')
}

export async function importWhitelist(
  settlementId: string,
  rows: Array<{ unit: string; phone: string; fullName: string }>,
) {
  const supabase = requireSupabase()
  const payload = rows.map((row) => ({
    settlement_id: settlementId,
    unit: row.unit,
    phone: row.phone,
    full_name: row.fullName || null,
  }))
  const { error } = await supabase.from('whitelist_residents').upsert(payload, {
    onConflict: 'settlement_id,phone',
  })
  if (error) fail(error, 'Не удалось импортировать список')
}

export async function resetResidentPassword(whitelistId: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('reset_resident_password', { p_whitelist_id: whitelistId })
  if (error) {
    const { error: fallbackError } = await supabase
      .from('whitelist_residents')
      .update({ is_activated: false })
      .eq('id', whitelistId)
    if (fallbackError) fail(fallbackError, 'Не удалось сбросить пароль')
  }
}

export async function fetchVehicles(settlementId: string, phone?: string): Promise<PermanentVehicle[]> {
  const supabase = requireSupabase()
  let query = supabase.from('permanent_vehicles').select('*').eq('settlement_id', settlementId).order('created_at')
  if (phone) query = query.eq('resident_phone', phone)
  const { data, error } = await query
  if (error) fail(error, 'Не удалось загрузить автомобили')
  return (data ?? []) as PermanentVehicle[]
}

export async function addVehicle(
  settlementId: string,
  unit: string,
  phone: string,
  plate: string,
  comment: string,
) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('permanent_vehicles').insert({
    settlement_id: settlementId,
    unit,
    resident_phone: phone,
    plate_number: plate,
    model_comment: comment || null,
  })
  if (error) fail(error, 'Не удалось добавить автомобиль')
}

export async function deleteVehicle(id: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('permanent_vehicles').delete().eq('id', id)
  if (error) fail(error, 'Не удалось удалить автомобиль')
}

export async function fetchPasses(settlementId: string, phone?: string): Promise<GuestPass[]> {
  const supabase = requireSupabase()
  let query = supabase
    .from('guest_passes')
    .select('*')
    .eq('settlement_id', settlementId)
    .order('visit_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (phone) query = query.eq('resident_phone', phone)
  const { data, error } = await query
  if (error) fail(error, 'Не удалось загрузить пропуска')
  return (data ?? []) as GuestPass[]
}

export async function createPass(input: {
  settlementId: string
  unit: string
  phone: string
  plate: string | null
  taxi: boolean
  visitDate: string
  validUntil?: string | null
  comment: string
}) {
  const supabase = requireSupabase()
  const validUntil = input.validUntil ?? input.visitDate
  const row = {
    settlement_id: input.settlementId,
    unit: input.unit,
    resident_phone: input.phone,
    plate_number: input.taxi ? null : input.plate,
    is_taxi_or_courier: input.taxi,
    visit_date: input.visitDate,
    valid_until: validUntil,
    comment: input.comment || null,
    status: 'active' as const,
  }
  let { error } = await supabase.from('guest_passes').insert(row)
  if (error && /valid_until|column/i.test(error.message)) {
    ;({ error } = await supabase.from('guest_passes').insert({
      settlement_id: input.settlementId,
      unit: input.unit,
      resident_phone: input.phone,
      plate_number: input.taxi ? null : input.plate,
      is_taxi_or_courier: input.taxi,
      visit_date: input.visitDate,
      comment: input.comment || null,
      status: 'active',
    }))
  }
  if (error) fail(error, 'Не удалось оформить пропуск')
}

export async function updatePass(input: {
  id: string
  plate: string | null
  taxi: boolean
  visitDate: string
  validUntil?: string | null
  comment: string
}) {
  const supabase = requireSupabase()
  const validUntil = input.validUntil ?? input.visitDate
  const { error } = await supabase
    .from('guest_passes')
    .update({
      plate_number: input.taxi ? null : input.plate,
      is_taxi_or_courier: input.taxi,
      visit_date: input.visitDate,
      valid_until: validUntil,
      comment: input.comment || null,
    })
    .eq('id', input.id)
    .eq('status', 'active')
  if (error) fail(error, 'Не удалось изменить пропуск')
}

export async function deletePass(id: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('guest_passes').delete().eq('id', id).eq('status', 'active')
  if (error) fail(error, 'Не удалось удалить пропуск')
}

export async function markPassUsed(id: string, overrideReason?: string) {
  const supabase = requireSupabase()
  const { error } = await supabase
    .from('guest_passes')
    .update({
      status: 'used',
      used_at: new Date().toISOString(),
      override_reason: overrideReason ?? null,
    })
    .eq('id', id)
  if (error) fail(error, 'Не удалось отметить пропуск')
}

export async function addGateOverride(settlementId: string, reason: GateOverrideReason) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('gate_overrides').insert({
    settlement_id: settlementId,
    reason,
  })
  if (!error) return

  const { error: fallbackError } = await supabase.from('guest_passes').insert({
    settlement_id: settlementId,
    unit: 'КПП',
    resident_phone: 'manual-override',
    plate_number: null,
    is_taxi_or_courier: true,
    visit_date: todayIsoDate(),
    comment: `Ручное открытие: ${reason}`,
    status: 'used',
    used_at: new Date().toISOString(),
    override_reason: reason,
  })
  if (fallbackError) fail(fallbackError, 'Не удалось зафиксировать ручное открытие')
}

export async function fetchNews(settlementId: string): Promise<NewsItem[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('news')
    .select('*')
    .eq('settlement_id', settlementId)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) fail(error, 'Не удалось загрузить новости')
  return (data ?? []) as NewsItem[]
}

export async function createNews(settlementId: string, title: string, content: string, pinned: boolean) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('news').insert({
    settlement_id: settlementId,
    title,
    content,
    is_pinned: pinned,
  })
  if (error) fail(error, 'Не удалось опубликовать новость')
}

export async function setNewsPinned(id: string, pinned: boolean) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('news').update({ is_pinned: pinned }).eq('id', id)
  if (error) fail(error, 'Не удалось изменить закрепление')
}

export async function deleteNews(id: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('news').delete().eq('id', id)
  if (error) fail(error, 'Не удалось удалить новость')
}

/** Сброс чек-листа онбординга: только тестовая территория «Сосновый берег». */
export async function resetTestUkOnboarding(settlementId: string) {
  if (!isTestSosnaSettlement(settlementId)) {
    throw new Error('Сброс доступен только для тестового сообщества «Сосновый берег»')
  }
  const supabase = requireSupabase()
  const { error: newsError } = await supabase.from('news').delete().eq('settlement_id', settlementId)
  if (newsError) fail(newsError, 'Не удалось удалить новости')
  const { error: whitelistError } = await supabase.from('whitelist_residents').delete().eq('settlement_id', settlementId)
  if (whitelistError) fail(whitelistError, 'Не удалось очистить реестр жителей')
}

export async function updateNews(id: string, title: string, content: string, pinned: boolean) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('news').update({ title, content, is_pinned: pinned }).eq('id', id)
  if (error) fail(error, 'Не удалось обновить новость')
}

export async function fetchTickets(settlementId: string, phone?: string): Promise<Ticket[]> {
  const supabase = requireSupabase()
  let query = supabase.from('tickets').select('*').eq('settlement_id', settlementId)
  if (phone) query = query.eq('resident_phone', phone)
  query = query.order('created_at', { ascending: false })
  const { data, error } = await query
  if (error) fail(error, 'Не удалось загрузить обращения')
  const rows = (data ?? []) as Ticket[]
  return rows.sort((a, b) => {
    const aKey = a.updated_at || a.created_at
    const bKey = b.updated_at || b.created_at
    return bKey.localeCompare(aKey)
  })
}

export async function createTicket(input: {
  settlementId: string
  unit: string
  phone: string
  category: string
  description: string
  photo: string | null
}) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('tickets').insert({
    settlement_id: input.settlementId,
    unit: input.unit,
    resident_phone: input.phone,
    category: input.category,
    description: input.description,
    photo_base64_or_url: input.photo,
    status: 'new',
  })
  if (error) fail(error, 'Не удалось отправить обращение')
}

export async function updateTicket(
  id: string,
  patch: { status?: TicketStatus; uk_comment?: string | null; uk_photo_base64_or_url?: string | null },
) {
  const supabase = requireSupabase()
  const withStamp = { ...patch, updated_at: new Date().toISOString() }
  let { error } = await supabase.from('tickets').update(withStamp).eq('id', id)
  if (error && /updated_at|column/i.test(error.message)) {
    ;({ error } = await supabase.from('tickets').update(patch).eq('id', id))
  }
  if (error) fail(error, 'Не удалось обновить обращение')
}

export async function rateTicket(id: string, rating: number, ratingComment: string | null) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('tickets')
    .update({
      rating,
      rating_comment: ratingComment,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .is('rating', null)
    .select('id')
    .maybeSingle()
  if (error) fail(error, 'Не удалось сохранить оценку')
  if (!data) fail({ message: 'denied' }, 'Не удалось сохранить оценку. Обновите политику RLS для жителя или обратитесь в УК.')
}
