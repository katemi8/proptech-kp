import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Project URL for supabase-js. REST path `/rest/v1` is stripped if present. */
const DEFAULT_SUPABASE_URL = 'ВАШ_API_URL'
const DEFAULT_SUPABASE_ANON_KEY = 'ВАШ_PUBLISHABLE_KEY'

const PLACEHOLDER_MARKERS = [
  'YOUR_PROJECT',
  'YOUR_ANON',
  'example.supabase.co',
  'ВАШ_API_URL',
  'ВАШ_PUBLISHABLE_KEY',
]

function looksLikePlaceholder(value: string): boolean {
  return PLACEHOLDER_MARKERS.some((marker) => value.includes(marker))
}

function normalizeSupabaseUrl(value: string): string {
  return value.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '')
}

function readEnv(value: string | undefined): string {
  const trimmed = value?.trim() ?? ''
  if (!trimmed || looksLikePlaceholder(trimmed)) return ''
  return trimmed
}

export const supabaseUrl = normalizeSupabaseUrl(
  readEnv(import.meta.env.VITE_SUPABASE_URL) || DEFAULT_SUPABASE_URL,
)
const supabaseAnonKey = readEnv(import.meta.env.VITE_SUPABASE_ANON_KEY) || DEFAULT_SUPABASE_ANON_KEY

export const isSupabaseConfigured =
  supabaseUrl.startsWith('https://') &&
  supabaseAnonKey.length > 20 &&
  !looksLikePlaceholder(supabaseUrl) &&
  !looksLikePlaceholder(supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase не настроен. Заполните .env по образцу .env.example.')
  }
  return supabase
}

/** Synthetic email for resident phone login via Supabase Auth. */
export function residentAuthEmail(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, '')
  return `r${digits}@resident.proptech.local`
}

const RESIDENT_EMAIL_SUFFIX = '@resident.proptech.local'

export function isResidentAuthEmail(email: string | undefined | null): boolean {
  return Boolean(email?.toLowerCase().endsWith(RESIDENT_EMAIL_SUFFIX))
}
