import { normalizeUnitForStorage } from '../utils/unitDisplay'
import { normalizePhone, sanitizeCsvCell } from '../utils/validation'

export type WhitelistImportRow = {
  unit: string
  phone: string
  fullName: string
}

export type WhitelistImportRowError = {
  line: number
  message: string
}

export type WhitelistImportResult = {
  rows: WhitelistImportRow[]
  errors: WhitelistImportRowError[]
  total: number
}

function splitLine(line: string): string[] {
  if (line.includes('\t')) return line.split('\t')
  if (line.includes(';')) return line.split(';')
  return line.split(',')
}

export function parseWhitelistPaste(text: string): WhitelistImportResult {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const rows: WhitelistImportRow[] = []
  const errors: WhitelistImportRowError[] = []

  const pushError = (line: number, message: string) => errors.push({ line, message })

  lines.forEach((line, index) => {
    const lineNo = index + 1
    const cells = splitLine(line).map((cell) => cell.trim())
    if (cells.length < 3) {
      pushError(lineNo, 'нужны три поля: участок, телефон и ФИО')
      return
    }

    const unit = normalizeUnitForStorage(sanitizeCsvCell(cells[0] ?? ''))
    const phoneRaw = sanitizeCsvCell(cells[1] ?? '', { isPhone: true })
    const fullName = sanitizeCsvCell(cells[2] ?? '')
    const phone = normalizePhone(phoneRaw)

    if (!unit) {
      pushError(lineNo, 'не указан номер участка')
      return
    }
    if (unit.length > 20) {
      pushError(lineNo, 'номер участка длиннее 20 символов')
      return
    }
    if (!phone) {
      pushError(lineNo, 'некорректный телефон РФ (ожидается +7 и 10 цифр)')
      return
    }
    if (!fullName) {
      pushError(lineNo, 'ФИО не может быть пустым')
      return
    }
    if (fullName.length > 100) {
      pushError(lineNo, 'ФИО длиннее 100 символов')
      return
    }

    rows.push({ unit, phone, fullName })
  })

  return { rows, errors, total: lines.length }
}
