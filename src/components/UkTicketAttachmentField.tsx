import { useId, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { compressImage, MAX_PHOTO_UPLOAD_BYTES } from '../utils/validation'

const ATTACHMENT_HINT = 'Форматы: JPG, PNG, WEBP, PDF. Максимум 5 МБ'

type UkTicketAttachmentFieldProps = {
  value: string | null
  onChange: (dataUrlOrUrl: string | null) => void
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
}

export function UkTicketAttachmentField({ value, onChange }: UkTicketAttachmentFieldProps) {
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
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    const isImage =
      file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)
    if (!isPdf && !isImage) {
      setError('Допустимы только JPG, PNG, WEBP и PDF')
      return
    }

    setBusy(true)
    setError('')
    try {
      if (isPdf) {
        const dataUrl = await readFileAsDataUrl(file)
        setFileName(file.name)
        onChange(dataUrl)
      } else {
        const compressed = await compressImage(file)
        setFileName(file.name)
        onChange(compressed.dataUrl)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обработать файл')
    } finally {
      setBusy(false)
    }
  }

  const isPdfValue = Boolean(value?.startsWith('data:application/pdf'))

  return (
    <div className="space-y-2">
      <input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg,application/pdf"
        className="sr-only"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <div className="flex items-center gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-pine-300 bg-pine-50 px-4 py-2.5 text-sm font-medium text-pine-800"
        >
          <FileUp className="h-4 w-4" aria-hidden />
          Выбрать файл
        </label>
        {value && (
          <button
            type="button"
            aria-label="Убрать файл"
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
      <p className="text-xs text-stone-500">{ATTACHMENT_HINT}</p>
      {fileName && <p className="text-sm text-stone-600">Файл: {fileName}</p>}
      {busy && <p className="text-sm text-stone-500">Обработка файла…</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {value && !isPdfValue && (
        <img src={value} alt="Превью" className="max-h-48 rounded-xl border border-stone-200 object-cover" />
      )}
      {value && isPdfValue && (
        <p className="text-sm font-medium text-pine-800">Прикреплён PDF-файл</p>
      )}
    </div>
  )
}

export function TicketUkAttachmentPreview({ url }: { url: string }) {
  if (url.startsWith('data:application/pdf')) {
    return (
      <a
        href={url}
        download="otchet-uk.pdf"
        className="mt-3 inline-flex rounded-xl bg-pine-50 px-3 py-2 text-sm font-medium text-pine-800 underline"
      >
        Скачать PDF-отчёт УК
      </a>
    )
  }
  return <img src={url} alt="Фотоотчёт УК" className="mt-3 max-h-48 rounded-xl object-cover" />
}