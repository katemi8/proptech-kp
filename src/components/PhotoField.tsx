import { useState } from 'react'
import { compressImage } from '../utils/validation'

type PhotoFieldProps = {
  label: string
  value: string | null
  onChange: (dataUrl: string | null) => void
  required?: boolean
}

export function PhotoField({ label, value, onChange, required }: PhotoFieldProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const compressed = await compressImage(file)
      onChange(compressed.dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обработать фото')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-stone-700">
        {label}
        <input
          type="file"
          accept="image/*"
          required={required && !value}
          className="mt-1 block w-full text-sm"
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
      </label>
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
