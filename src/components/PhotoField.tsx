import { useId, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { compressImage, MAX_PHOTO_UPLOAD_BYTES, PHOTO_UPLOAD_HINT } from '../utils/validation'

type PhotoFieldProps = {
  label: string
  value: string | null
  onChange: (dataUrl: string | null) => void
  required?: boolean
  variant?: 'default' | 'attachButton'
}

export function PhotoField({ label, value, onChange, required, variant = 'default' }: PhotoFieldProps) {
  const inputId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)

  async function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_PHOTO_UPLOAD_BYTES) {
      setError('Файл слишком большой. Максимальный размер — 5 МБ')
      return
    }
    setBusy(true)
    setError('')
    try {
      const compressed = await compressImage(file)
      setFileName(file.name)
      onChange(compressed.dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обработать фото')
    } finally {
      setBusy(false)
    }
  }

  if (variant === 'attachButton') {
    return (
      <div className="space-y-2">
        <span className="block text-sm font-medium text-stone-700">{label}</span>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/jpg"
          required={required && !value}
          className="sr-only"
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
        <div className="flex items-center gap-2">
          <label
            htmlFor={inputId}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-pine-300 bg-pine-50 px-3 py-2.5 text-sm font-medium text-pine-800"
          >
            <ImagePlus className="h-4 w-4" aria-hidden />
            {value ? 'Изменить фото' : 'Прикрепить фото'}
          </label>
          {value && (
            <button
              type="button"
              aria-label="Убрать фото"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 text-stone-600"
              onClick={() => {
                setFileName(null)
                onChange(null)
              }}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="text-xs text-stone-500">{PHOTO_UPLOAD_HINT}</p>
        {fileName && <p className="text-sm text-stone-600">Файл: {fileName}</p>}
        {busy && <p className="text-sm text-stone-500">Сжимаем фото…</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {value && (
          <img src={value} alt="Превью" className="max-h-48 rounded-xl border border-stone-200 object-cover" />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-stone-700" htmlFor={inputId}>
        {label}
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/jpg"
          required={required && !value}
          className="mt-1 block w-full text-sm"
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
      </label>
      <p className="text-xs text-stone-500">{PHOTO_UPLOAD_HINT}</p>
      {busy && <p className="text-sm text-stone-500">Сжимаем фото…</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {value && (
        <div className="space-y-2">
          <img src={value} alt="Превью" className="max-h-48 rounded-xl border border-stone-200 object-cover" />
          <button type="button" className="text-sm text-pine-700 underline" onClick={() => onChange(null)}>
            Убрать фото
          </button>
        </div>
      )}
    </div>
  )
}