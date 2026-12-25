import { requireSupabase, residentAuthEmail } from './supabase'
import type { SettlementPublic, WhitelistHit } from './types'
import { RESIDENT_ALREADY_REGISTERED_MESSAGE } from '../utils/legalTexts'
import { normalizePhone, sanitizePlainText } from '../utils/validation'
import { TimeoutError, withTimeout } from '../utils/withTimeout'

export type ResidentMembership = {
  settlement_id: string
  settlement_name: string
  uk_contacts: string
  unit: string
  full_name: string | null
  phone: string
}

export function isTransientNetworkError(message: string): boolean {
  return /Нет связи|нет ответа|TimeoutError|failed to fetch|networkerror|load failed/i.test(message)
}

export function toUserError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback
  if (/failed to fetch|networkerror|load failed|fetch/i.test(message)) {
    return 'Нет связи с сервером. Проверьте интернет и ключи Supabase.'
  }
  return message || fallback
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function rpcError(
  error: { message?: string; details?: string; code?: string } | null,
  fallback: string,
): never {
  const raw = error?.message || error?.details || fallback
  if (error?.code === '42883' || /function .* does not exist/i.test(raw)) {
    if (/register_uk_account/i.test(raw)) {
      throw new Error('В Supabase нет функции register_uk_account. Примените supabase/schema.sql.')
    }
    if (/activate_resident_for_settlement/i.test(raw)) {
      throw new Error(
        'В Supabase устарела функция регистрации жителя. Выполните supabase/patch-resident-registration.sql',
      )
    }
    if (/lookup_resident_settlements/i.test(raw)) {
      throw new Error(
        'В Supabase нет поиска жителя по телефону. Выполните supabase/patch-resident-registration.sql',
      )
    }
  }
  if (/PGRST202/i.test(raw) && /activate_resident_for_settlement/i.test(raw)) {
    throw new Error(
      'В Supabase устарела функция регистрации жителя. Выполните supabase/patch-resident-registration.sql',
    )
  }
  if (/уже активирован|уже есть пароль/i.test(raw)) {
    throw new Error(RESIDENT_ALREADY_REGISTERED_MESSAGE)
  }
  throw new Error(toUserError(raw, fallback))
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
    rpcError(error, 'Не удалось проверить телефон в списке жителей')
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
  return (data ?? []).map((row: WhitelistHit) => {
    const hit = row
    return {
      ...hit,
      is_activated: hit.is_activated === true,
      must_reactivate: hit.must_reactivate === true,
    }
  })
}

/** Уже есть пароль и вход с этими данными возможен — повторная регистрация не нужна. */
export async function isResidentAlreadyRegistered(phone: string, password: string): Promise<boolean> {
  try {
    await signInResidentOnce(phone, password)
    const supabase = requireSupabase()
    await supabase.auth.signOut()
    return true
  } catch {
    return false
  }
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

async function signInResidentOnce(phone: string, password: string) {
  const normalized = normalizePhone(phone)
  if (!normalized) throw new Error('Укажите корректный телефон')
  const supabase = requireSupabase()
  const { error } = await withTimeout(
    supabase.auth.signInWithPassword({
      email: residentAuthEmail(normalized),
      password,
    }),
    28_000,
    'Вход',
  )
  if (error) {
    const message = toUserError(error, 'Неверный телефон или пароль')
    throw new Error(message.startsWith('Нет связи') ? message : 'Неверный телефон или пароль')
  }
}

/** До 3 попыток при обрывах сети (типично на мобильном LTE). */
export async function loginResident(phone: string, password: string) {
  let lastErr: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await signInResidentOnce(phone, password)
      return
    } catch (err) {
      lastErr = err
      const msg = err instanceof Error ? err.message : ''
      if (!isTransientNetworkError(msg) || attempt === 2) throw err
      await sleep(800 * (attempt + 1))
    }
  }
  throw lastErr
}

export async function registerUk(email: string, password: string, secretWord: string) {
  const normalizedEmail = email.trim().toLowerCase()
  const word = sanitizePlainText(secretWord)
  if (word.length < 3) throw new Error('Кодовое слово должно быть не короче 3 символов')
  const supabase = requireSupabase()
  const { data, error } = await withTimeout(
    supabase.rpc('register_uk_account', {
      p_email: normalizedEmail,
      p_password: password,
      p_secret_word: word,
    }),
    35_000,
    'register_uk_account',
  )
  if (error) rpcError(error, 'Не удалось зарегистрировать УК')
  if (data == null) throw new Error('Не удалось зарегистрировать УК')

  let lastErr: unknown
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await loginUk(normalizedEmail, password)
      return
    } catch (err) {
      lastErr = err
      if (attempt < 3) await sleep(500 * (attempt + 1))
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : ''
  throw new Error(
    msg && !msg.includes('Неверный email')
      ? msg
      : 'Аккаунт создан, но автоматический вход не удался. Войдите с email и паролем вручную.',
  )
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
    35_000,
    'activate_resident_for_settlement',
  )
  if (error) rpcError(error, 'Не удалось активировать аккаунт')
  await loginResident(phone, password)
}

export async function syncResidentMembershipsQuiet() {
  const supabase = requireSupabase()
  try {
    await withTimeout(supabase.rpc('sync_resident_memberships'), 15_000, 'sync_resident_memberships')
  } catch {
    /* не блокируем UI */
  }
}

async function fetchMyResidentSettlementsViaRest(): Promise<ResidentMembership[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('whitelist_residents')
    .select('settlement_id, unit, full_name, phone, settlements!inner(name, uk_contacts)')
    .eq('is_activated', true)

  if (error) {
    rpcError(error, 'Не удалось загрузить сообщество жителя')
  }

  return (data ?? []).map((row) => {
    const settlement = row.settlements as { name: string; uk_contacts: string } | { name: string; uk_contacts: string }[]
    const meta = Array.isArray(settlement) ? settlement[0] : settlement
    return {
      settlement_id: row.settlement_id,
      settlement_name: meta?.name ?? '',
      uk_contacts: meta?.uk_contacts ?? '',
      unit: row.unit,
      full_name: row.full_name,
      phone: row.phone,
    }
  })
}

async function fetchMyResidentSettlementsOnce(): Promise<ResidentMembership[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_my_resident_settlements')
  if (!error) {
    return (data ?? []) as ResidentMembership[]
  }
  if (/function|does not exist|42883/i.test(error.message ?? '')) {
    return fetchMyResidentSettlementsViaRest()
  }
  rpcError(error, 'Не удалось загрузить сообщество жителя')
}

/** После входа: sync + RPC с повтором; не вызывать на экране логина (медленная сеть). */
export async function loadResidentMembershipsAfterAuth(): Promise<ResidentMembership[]> {
  await syncResidentMembershipsQuiet()
  const load = () => withTimeout(fetchMyResidentSettlementsOnce(), 35_000, 'Загрузка профиля')
  try {
    return await load()
  } catch (err) {
    if (err instanceof TimeoutError) {
      await syncResidentMembershipsQuiet()
      try {
        return await load()
      } catch (retryErr) {
        throw new Error(
          toUserError(
            retryErr,
            'Медленный ответ Supabase. Проверьте интернет или повторите позже.',
          ),
        )
      }
    }
    throw err
  }
}

export async function recoverResident(phone: string, secretWord: string, newPassword: string) {
  try {
    await signInResidentOnce(phone, newPassword)
    throw new Error('Задайте пароль, отличный от текущего')
  } catch (err) {
    if (err instanceof Error && err.message === 'Задайте пароль, отличный от текущего') {
      throw err
    }
  }
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('recover_resident_account', {
    p_phone: phone,
    p_secret_word: secretWord,
    p_new_password: newPassword,
  })
  if (error) {
    const raw = error.message || ''
    if (/Неверный номер телефона или кодовое слово/i.test(raw)) {
      throw new Error('Неверные данные. Проверьте телефон и кодовое слово.')
    }
    rpcError(error, 'Не удалось восстановить пароль')
  }
}

export async function fetchMyResidentSettlements() {
  return fetchMyResidentSettlementsOnce()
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
