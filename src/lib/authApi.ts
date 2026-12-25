import { requireSupabase, residentAuthEmail } from './supabase'
import type { SettlementPublic, WhitelistHit } from './types'
import { normalizePhone } from '../utils/validation'
import { withTimeout } from '../utils/withTimeout'

export function toUserError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback
  if (/failed to fetch|networkerror|load failed|fetch/i.test(message)) {
    return 'Нет связи с сервером. Проверьте интернет и ключи Supabase.'
  }
  return message || fallback
}

function rpcError(error: { message?: string; details?: string } | null, fallback: string): never {
  throw new Error(toUserError(error?.message || error?.details || fallback, fallback))
}

export async function fetchSettlementByInvite(invite: string): Promise<SettlementPublic | null> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_settlement_by_invite', { p_invite: invite })
  if (error) rpcError(error, 'Не удалось открыть ссылку')
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return null
  const r = row as { id: string; name: string; uk_contacts: string; invite_code?: string }
  return { id: r.id, name: r.name, uk_contacts: r.uk_contacts, invite_code: r.invite_code ?? '' }
}

export async function fetchSettlementById(settlementId: string): Promise<SettlementPublic | null> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_settlement_by_id', { p_id: settlementId })
  if (error) rpcError(error, 'Не удалось открыть ссылку')
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return null
  const r = row as { id: string; name: string; uk_contacts: string }
  return { id: r.id, name: r.name, uk_contacts: r.uk_contacts, invite_code: '' }
}

export async function checkWhitelistForSettlement(settlementId: string, phone: string) {
  const supabase = requireSupabase()
  const { data, error } = await withTimeout(
    supabase.rpc('check_whitelist_for_settlement', {
      p_settlement_id: settlementId,
      p_phone: phone,
    }),
    10_000,
    'check_whitelist_for_settlement',
  )
  if (error) {
    rpcError(
      error,
      'Не удалось проверить телефон (обновите SQL в Supabase: patch-resident-secret-word-demo.sql)',
    )
  }
  const row = Array.isArray(data) ? data[0] : data
  return row as {
    found: boolean
    settlement_id: string | null
    settlement_name: string | null
    uk_contacts: string | null
    unit: string | null
    full_name: string | null
    is_activated: boolean
  }
}

export async function lookupResidentSettlements(phone: string): Promise<WhitelistHit[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('lookup_resident_settlements', { p_phone: phone })
  if (error) rpcError(error, 'Не удалось найти сообщества')
  return (data ?? []) as WhitelistHit[]
}

export async function loginUk(email: string, password: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error) {
    const message = toUserError(error, 'Неверный email или пароль')
    throw new Error(message.startsWith('Нет связи') ? message : 'Неверный email или пароль')
  }
}

export async function loginResident(phone: string, password: string) {
  const normalized = normalizePhone(phone)
  if (!normalized) throw new Error('Укажите корректный телефон')
  const supabase = requireSupabase()
  const { error } = await supabase.auth.signInWithPassword({
    email: residentAuthEmail(normalized),
    password,
  })
  if (error) {
    const message = toUserError(error, 'Неверный телефон или пароль')
    throw new Error(message.startsWith('Нет связи') ? message : 'Неверный телефон или пароль')
  }
  await ensureResidentMembershipsAfterSignIn()
}

async function ensureResidentMembershipsAfterSignIn() {
  const supabase = requireSupabase()
  let memberships = await withTimeout(fetchMyResidentSettlements(), 12_000, 'Загрузка профиля')
  if (memberships.length === 0) {
    await withTimeout(supabase.rpc('sync_resident_memberships'), 12_000, 'sync_resident_memberships')
    memberships = await withTimeout(fetchMyResidentSettlements(), 12_000, 'Загрузка профиля')
  }
  if (memberships.length === 0) {
    await supabase.auth.signOut()
    throw new Error('Доступ сброшен. Задайте новый пароль во вкладке «Регистрация» или обратитесь в УК.')
  }
}

export async function registerUk(email: string, password: string, secretWord: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('register_uk_account', {
    p_email: email,
    p_password: password,
    p_secret_word: secretWord,
  })
  if (error) rpcError(error, 'Не удалось зарегистрировать УК')
  await loginUk(email, password)
}

export async function recoverUk(email: string, secretWord: string, newPassword: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('recover_uk_account', {
    p_email: email,
    p_secret_word: secretWord,
    p_new_password: newPassword,
  })
  if (error) rpcError(error, 'Не удалось восстановить пароль')
}

export async function activateResidentForSettlement(
  settlementId: string,
  phone: string,
  password: string,
  secretWord: string,
  consent: boolean,
) {
  const supabase = requireSupabase()
  const { error } = await withTimeout(
    supabase.rpc('activate_resident_for_settlement', {
      p_settlement_id: settlementId,
      p_phone: phone,
      p_password: password,
      p_secret_word: secretWord,
      p_consent: consent,
    }),
    15_000,
    'activate_resident_for_settlement',
  )
  if (error) rpcError(error, 'Не удалось активировать аккаунт')
  const normalized = normalizePhone(phone)
  if (!normalized) throw new Error('Укажите корректный телефон')
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: residentAuthEmail(normalized),
    password,
  })
  if (signInError) {
    rpcError(signInError, 'Вход после активации не удался')
  }
  await ensureResidentMembershipsAfterSignIn()
}

export async function recoverResident(phone: string, secretWord: string, newPassword: string) {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('recover_resident_account', {
    p_phone: phone,
    p_secret_word: secretWord,
    p_new_password: newPassword,
  })
  if (error) rpcError(error, 'Не удалось восстановить пароль')
}

export async function fetchMyResidentSettlements() {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_my_resident_settlements')
  if (error) rpcError(error, 'Не удалось загрузить сообщество жителя')
  return (data ?? []) as Array<{
    settlement_id: string
    settlement_name: string
    uk_contacts: string
    unit: string
    full_name: string | null
    phone: string
  }>
}

export async function fetchMyUkSettlements() {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_my_uk_settlements')
  if (error) rpcError(error, 'Не удалось загрузить сообщества УК')
  return (data ?? []) as Array<{
    settlement_id: string
    settlement_name: string
    uk_contacts: string
    invite_code: string
  }>
}

export async function fetchUkProfile(userId?: string) {
  const supabase = requireSupabase()
  let uid = userId
  if (!uid) {
    const { data } = await supabase.auth.getSession()
    uid = data.session?.user?.id
  }
  if (!uid) return null
  const user = { id: uid }
  const { data } = await supabase.from('uk_profiles').select('id, email').eq('id', user.id).maybeSingle()
  return data
}
