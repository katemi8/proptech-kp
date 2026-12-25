const CYR_TO_LAT: Record<string, string> = {
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  У: 'Y',
  Х: 'X',
  а: 'A',
  в: 'B',
  е: 'E',
  к: 'K',
  м: 'M',
  н: 'H',
  о: 'O',
  р: 'P',
  с: 'C',
  т: 'T',
  у: 'Y',
  х: 'X',
}

const HTML_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Escape HTML special characters to prevent XSS when rendering text. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE[char] ?? char)
}

/** Strip tags and escape remaining text for safe storage/display. */
export function sanitizeText(value: string): string {
  const withoutTags = value.replace(/<[^>]*>/g, '')
  return escapeHtml(withoutTags).trim()
}

/** Strip tags for values stored in DB and rendered by React as text. */
export function sanitizePlainText(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

/**
 * Neutralize CSV/Excel formula injection.
 * Leading = + - @ are stripped, except a phone that starts with +7.
 */
export function sanitizeCsvCell(value: string, options?: { isPhone?: boolean }): string {
  let cell = value.replace(/^\uFEFF/, '').trim()
  if (options?.isPhone) {
    const compact = cell.replace(/[\s()-]/g, '')
    if (compact.startsWith('+7') || compact.startsWith('7') || compact.startsWith('8')) {
      return cell
    }
  }

  while (cell.length > 0 && /^[=+\-@]/.test(cell)) {
    cell = cell.slice(1).trimStart()
  }
  return cell
}

/** Digits only, then convert 8XXXXXXXXXX / 7XXXXXXXXXX / 9XXXXXXXXX to +7XXXXXXXXXX. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  if (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) {
    return `+7${digits.slice(1)}`
  }
  if (digits.length === 10 && digits.startsWith('9')) {
    return `+7${digits}`
  }
  return null
}

export function isValidPhone(input: string): boolean {
  return normalizePhone(input) !== null
}

export function isValidEmail(input: string): boolean {
  const trimmed = sanitizePlainText(input).toLowerCase()
  if (!trimmed || trimmed.length > 100) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

/** Display mask: +7 (999) 999-99-99 */
export function formatPhoneMask(input: string): string {
  const digits = input.replace(/\D/g, '')
  let national = digits
  if (national.startsWith('8') || national.startsWith('7')) {
    national = national.slice(1)
  }
  national = national.slice(0, 10)

  const parts = [
    national.slice(0, 3),
    national.slice(3, 6),
    national.slice(6, 8),
    national.slice(8, 10),
  ]

  if (national.length === 0) return input.trim() === '' ? '' : '+7'
  if (national.length <= 3) return `+7 (${parts[0]}`
  if (national.length <= 6) return `+7 (${parts[0]}) ${parts[1]}`
  if (national.length <= 8) return `+7 (${parts[0]}) ${parts[1]}-${parts[2]}`
  return `+7 (${parts[0]}) ${parts[1]}-${parts[2]}-${parts[3]}`
}

export function formatPhoneDisplay(normalized: string): string {
  return formatPhoneMask(normalized)
}

/**
 * Canonical form for plate SEARCH only.
 * Maps lookalike Cyrillic letters to Latin and uppercases.
 * Does not rewrite the value stored on the vehicle card (moto / foreign plates).
 */
export function normalizePlateForSearch(plate: string): string {
  return plate
    .split('')
    .map((char) => CYR_TO_LAT[char] ?? char)
    .join('')
    .toUpperCase()
    .replace(/[\s-]/g, '')
}

export function platesMatchSearch(storedPlate: string, query: string): boolean {
  const haystack = normalizePlateForSearch(storedPlate)
  const needle = normalizePlateForSearch(query)
  if (!needle) return false
  return haystack.includes(needle)
}

const MAX_IMAGE_WIDTH = 1024
const JPEG_QUALITY = 0.7
const TARGET_MAX_BYTES = 150 * 1024

export type CompressedImage = {
  blob: Blob
  dataUrl: string
  width: number
  height: number
  byteSize: number
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Не удалось прочитать изображение'))
    }
    image.src = url
  })
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Не удалось сжать изображение'))
          return
        }
        resolve(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось закодировать изображение'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Client-side photo compression via canvas:
 * max width 1024px, JPEG quality 0.7, target < 150 KB.
 */
export async function compressImage(file: File): Promise<CompressedImage> {
  const image = await loadImage(file)
  const scale = image.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / image.width : 1
  let width = Math.max(1, Math.round(image.width * scale))
  let height = Math.max(1, Math.round(image.height * scale))

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas недоступен в этом браузере')
  }

  let quality = JPEG_QUALITY
  let blob: Blob | null = null

  for (let attempt = 0; attempt < 10; attempt += 1) {
    canvas.width = width
    canvas.height = height
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    blob = await canvasToJpeg(canvas, quality)
    if (blob.size <= TARGET_MAX_BYTES) break
    if (quality > 0.4) {
      quality = Math.max(0.4, quality - 0.1)
    } else {
      width = Math.max(320, Math.round(width * 0.85))
      height = Math.max(1, Math.round(height * 0.85))
    }
  }

  if (!blob) {
    throw new Error('Не удалось сжать изображение')
  }

  return {
    blob,
    dataUrl: await blobToDataUrl(blob),
    width,
    height,
    byteSize: blob.size,
  }
}

export function isStrongEnoughPassword(password: string): boolean {
  return password.length >= 6
}

export const MAX_PHOTO_UPLOAD_BYTES = 5 * 1024 * 1024

export const PHOTO_UPLOAD_HINT = 'Форматы: JPG, PNG, WEBP. Максимальный размер — 5 МБ'

export function sanitizePlateInput(value: string): string {
  return value.replace(/[^\p{L}\p{N}\s-]/gu, '').slice(0, 15)
}

export function formatPlateDisplay(plate: string | null | undefined): string {
  if (!plate?.trim()) return 'Без номера'
  return plate.trim().toUpperCase()
}

export function formatNewsDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
