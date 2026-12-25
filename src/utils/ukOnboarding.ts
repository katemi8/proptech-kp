import type { WhitelistResident } from '../lib/types'

/** Тестовая территория «Сосновый берег» из seed (schema.sql). */
export const TEST_SOSNA_SETTLEMENT_ID = '11111111-1111-4111-8111-111111111111'
export const TEST_SOSNA_INVITE_CODE = 'SOSNA-2026'

function inviteUrl(inviteCode: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('invite', inviteCode)
  return url.toString()
}

export const WELCOME_NEWS_TITLE = 'Добро пожаловать в наш онлайн-сервис!'

export const WELCOME_NEWS_BODY =
  'Уважаемые жители! Теперь всё важное — в одном месте: заказ пропуска на авто или такси за 10 секунд, объявления УК без лишнего шума в чатах и прямые обращения к управляющей компании. Войдите по номеру телефона из реестра УК — SMS не требуются.'

export const WHITELIST_CSV_SAMPLE =
  '42; +79991234567; Иванов Иван Иванович\n15; +79997654321; Петрова Анна Сергеевна\n7; +79995556677; Сидоров Пётр Ильич'

function checklistHiddenKey(settlementId: string) {
  return `proptech.ukChecklistHidden.${settlementId}`
}

function inviteCopiedKey(settlementId: string) {
  return `proptech.ukInviteCopied.${settlementId}`
}

export function readChecklistHidden(settlementId: string): boolean {
  return localStorage.getItem(checklistHiddenKey(settlementId)) === '1'
}

export function setChecklistHidden(settlementId: string, hidden: boolean) {
  if (hidden) localStorage.setItem(checklistHiddenKey(settlementId), '1')
  else localStorage.removeItem(checklistHiddenKey(settlementId))
}

export function readInviteCopied(settlementId: string): boolean {
  return localStorage.getItem(inviteCopiedKey(settlementId)) === '1'
}

export function markInviteCopied(settlementId: string) {
  localStorage.setItem(inviteCopiedKey(settlementId), '1')
}

export function resetUkOnboardingLocal(settlementId: string) {
  localStorage.removeItem(checklistHiddenKey(settlementId))
  localStorage.removeItem(inviteCopiedKey(settlementId))
}

export function isTestSosnaSettlement(settlementId: string, inviteCode?: string | null): boolean {
  return settlementId === TEST_SOSNA_SETTLEMENT_ID || inviteCode === TEST_SOSNA_INVITE_CODE
}

export function buildResidentChatInviteText(settlementName: string, inviteCode: string): string {
  const link = inviteUrl(inviteCode)
  return `Добрый день, соседи!

Запустили онлайн-сервис для территории «${settlementName}».

Здесь можно за пару секунд оформить пропуск на авто или такси, читать объявления УК и отправлять обращения напрямую в управляющую компанию.

Вход по номеру телефона из реестра УК (SMS не нужны).
Код доступа: ${inviteCode}
Ссылка: ${link}`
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