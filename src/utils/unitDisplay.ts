/** Убирает лишние «№» и пробелы при сохранении участка. */
export function normalizeUnitForStorage(unit: string): string {
  let value = unit.trim()
  while (/^№\s*/u.test(value)) {
    value = value.replace(/^№\s*/u, '').trim()
  }
  return value
}

/** Показ участка с одним префиксом № (№45, не №№45). */
export function formatUnitLabel(unit: string): string {
  const core = normalizeUnitForStorage(unit)
  if (!core) return '—'
  return `№${core}`
}