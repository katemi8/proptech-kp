import { normalizePhone, sanitizeCsvCell } from '../utils/validation'

export type WhitelistImportRow = {
  unit: string
  phone: string
  fullName: string
}

export type WhitelistImportResult = {
  rows: WhitelistImportRow[]
  errors: string[]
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
  const errors: string[] = []

  lines.forEach((line, index) => {
    const cells = splitLine(line).map((cell) => cell.trim())
    if (cells.length < 2) {
      errors.push(`Строка ${index + 1}: нужны участок и телефон`)
      return
    }

    const unit = sanitizeCsvCell(cells[0] ?? '')
    const phoneRaw = sanitizeCsvCell(cells[1] ?? '', { isPhone: true })
    const fullName = sanitizeCsvCell(cells[2] ?? '')
    const phone = normalizePhone(phoneRaw)

    if (!unit) {
      errors.push(`Строка ${index + 1}: пустой участок`)
      return
    }
    if (!phone) {
      errors.push(`Строка ${index + 1}: некорректный телефон`)
      return
    }

    rows.push({ unit, phone, fullName })
  })

  return { rows, errors, total: lines.length }
}
