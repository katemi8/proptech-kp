import {
  escapeHtml,
  formatPhoneMask,
  normalizePhone,
  normalizePlateForSearch,
  platesMatchSearch,
  sanitizeCsvCell,
  sanitizeText,
} from './validation.ts'

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message)
}

assert(escapeHtml('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;', 'escapeHtml')
assert(sanitizeText('  <b>Привет</b>  ') === 'Привет', 'sanitizeText')
assert(sanitizeCsvCell('=CMD()') === 'CMD()', 'csv equals')
assert(sanitizeCsvCell('+SUM(A1)') === 'SUM(A1)', 'csv plus')
assert(sanitizeCsvCell('-1+2') === '1+2', 'csv minus')
assert(sanitizeCsvCell('@hack') === 'hack', 'csv at')
assert(sanitizeCsvCell('+7 (999) 123-45-67', { isPhone: true }) === '+7 (999) 123-45-67', 'csv phone +7')
assert(normalizePhone('8 999 123-45-67') === '+79991234567', 'phone 8')
assert(normalizePhone('+7 (999) 123-45-67') === '+79991234567', 'phone mask')
assert(normalizePhone('9991234567') === '+79991234567', 'phone 10 digits')
assert(formatPhoneMask('9991234567') === '+7 (999) 123-45-67', 'mask')
assert(normalizePlateForSearch('а123вс') === 'A123BC', 'plate cyr')
assert(normalizePlateForSearch('A123BC') === 'A123BC', 'plate lat')
assert(platesMatchSearch('а123вс 77', 'A123'), 'plate search')
assert(normalizePlateForSearch('MOTO-99') === 'MOTO99', 'foreign/moto kept except separators')

console.log('validation tests passed')
