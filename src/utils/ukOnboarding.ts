import type { WhitelistResident } from '../lib/types'

/** Тестовое сообщество «Сосновый берег» из seed (schema.sql). */
export const TEST_SOSNA_SETTLEMENT_ID = '11111111-1111-4111-8111-111111111111'

export const AUTO_WELCOME_NEWS_TITLE = 'Добро пожаловать!'

export const AUTO_WELCOME_NEWS_BODY =
  'Добро пожаловать в онлайн-сервис нашего сообщества! Здесь можно за пару секунд оформить пропуск на авто или такси, читать объявления и отправлять обращения напрямую в УК.'

export const WHITELIST_CSV_SAMPLE =
  '42; +79991234567; Иванов Иван Иванович\n15; +79997654321; Петрова Анна Сергеевна\n7; +79995556677; Сидоров Пётр Ильич'

function inviteLinkCopiedKey(settlementId: string) {
  return `proptech.ukInviteCopied.${settlementId}`
}

function onboardingSuccessBannerKey(settlementId: string) {
  return `proptech.ukOnboardingSuccessDismissed.${settlementId}`
}

export function readOnboardingSuccessBannerDismissed(settlementId: string): boolean {
  return localStorage.getItem(onboardingSuccessBannerKey(settlementId)) === '1'
}

export function dismissOnboardingSuccessBanner(settlementId: string) {
  localStorage.setItem(onboardingSuccessBannerKey(settlementId), '1')
}

export function readInviteCopied(settlementId: string): boolean {
  return localStorage.getItem(inviteLinkCopiedKey(settlementId)) === '1'
}

export function markInviteCopied(settlementId: string) {
  localStorage.setItem(inviteLinkCopiedKey(settlementId), '1')
}

export function resetUkOnboardingLocal(settlementId: string) {
  localStorage.removeItem(inviteLinkCopiedKey(settlementId))
  localStorage.removeItem(onboardingSuccessBannerKey(settlementId))
}

export function isTestSosnaSettlement(settlementId: string): boolean {
  return settlementId === TEST_SOSNA_SETTLEMENT_ID
}

export function communityServiceUrl(settlementId: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('community', settlementId)
  return url.toString()
}

export function readCommunityIdFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get('community')?.trim()
  return id || null
}

export function buildResidentChatInviteText(settlementName: string, settlementId: string): string {
  const link = communityServiceUrl(settlementId)
  return `Добрый день, соседи!

Запустили онлайн-сервис сообщества «${settlementName}».

Здесь можно за пару секунд оформить пропуск на авто или такси, читать объявления УК и отправлять обращения напрямую в управляющую компанию.

Вход по номеру телефона из списка УК (SMS не нужны).
Ссылка на сервис: ${link}`
}

export function isDemoWhitelistRow(row: WhitelistResident): boolean {
  const unit = row.unit.toLowerCase()
  const name = (row.full_name || '').toLowerCase()
  return /тест|test|demo|пример/.test(unit) || /тест|test|demo|пример/.test(name)
}

export function showResidentsOnboarding(rows: WhitelistResident[]): boolean {
  if (rows.length === 0) return true
  if (rows.length === 1 && isDemoWhitelistRow(rows[0])) return true
  return false
}

export function downloadWhitelistSampleCsv() {
  const blob = new Blob([WHITELIST_CSV_SAMPLE], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'primer-zhiteley-kp.csv'
  anchor.click()
  URL.revokeObjectURL(url)
}