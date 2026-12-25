const LEGACY_KEY = 'proptech.settlementId'
const UK_KEY = 'proptech.ukSettlementId'
const RESIDENT_KEY = 'proptech.residentSettlementId'

export function readUkSettlementId(): string | null {
  const uk = localStorage.getItem(UK_KEY)
  if (uk) return uk
  const legacy = localStorage.getItem(LEGACY_KEY)
  if (legacy) {
    localStorage.setItem(UK_KEY, legacy)
    return legacy
  }
  return null
}

export function writeUkSettlementId(id: string) {
  localStorage.setItem(UK_KEY, id)
}

export function clearUkSettlementId() {
  localStorage.removeItem(UK_KEY)
  localStorage.removeItem(LEGACY_KEY)
}

export function readResidentSettlementId(): string | null {
  const resident = localStorage.getItem(RESIDENT_KEY)
  if (resident) return resident
  const legacy = localStorage.getItem(LEGACY_KEY)
  if (legacy) {
    localStorage.setItem(RESIDENT_KEY, legacy)
    return legacy
  }
  return null
}

export function writeResidentSettlementId(id: string) {
  localStorage.setItem(RESIDENT_KEY, id)
}

export function clearResidentSettlementId() {
  localStorage.removeItem(RESIDENT_KEY)
  localStorage.removeItem(LEGACY_KEY)
}