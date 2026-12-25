import type { WhitelistResident } from '../lib/types'

function inviteUrl(inviteCode: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('invite', inviteCode)
  return url.toString()
}

export const WELCOME_NEWS_TITLE = 'Добро пожаловать в онлайн-сервис нашего посёлка!'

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

export function buildResidentChatInviteText(settlementName: string, inviteCode: string): string {
  const link = inviteUrl(inviteCode)
  return `Добрый день, соседи!

Запустили онлайн-сервис посёлка «${settlementName}».

Здесь можно за пару секунд оформить пропуск на авто или такси, читать объявления УК и отправлять обращения напрямую в управляющую компанию.

Вход по номеру телефона из реестра УК (SMS не нужны).
Инвайт-код: ${inviteCode}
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