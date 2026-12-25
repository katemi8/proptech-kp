import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar } from 'lucide-react'
import { addIsoDays, formatIsoDateRu } from '../utils/passDisplay'
import { inputClass } from './ui'

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

type VisitDateRangePickerProps = {
  minDate: string
  startDate: string
  endDate: string
  singleDateOnly?: boolean
  onChange: (start: string, end: string) => void
}

function monthMatrix(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1)
  const startWeekday = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (string | null)[] = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push(iso)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const rows: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
  return rows
}

export function VisitDateRangePicker({
  minDate,
  startDate,
  endDate,
  singleDateOnly = false,
  onChange,
}: VisitDateRangePickerProps) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const viewFromStart = new Date(`${startDate}T12:00:00`)
  const [viewYear, setViewYear] = useState(viewFromStart.getFullYear())
  const [viewMonth, setViewMonth] = useState(viewFromStart.getMonth())

  const display =
    endDate !== startDate
      ? `${formatIsoDateRu(startDate)} — ${formatIsoDateRu(endDate)}`
      : formatIsoDateRu(startDate)

  useEffect(() => {
    if (!open) return
    const onDoc = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const matrix = useMemo(() => monthMatrix(viewYear, viewMonth), [viewYear, viewMonth])

  function inRange(iso: string) {
    if (!iso) return false
    const lo = startDate <= endDate ? startDate : endDate
    const hi = startDate <= endDate ? endDate : startDate
    return iso >= lo && iso <= hi
  }

  function pickDay(iso: string) {
    if (iso < minDate) return
    if (singleDateOnly) {
      onChange(iso, iso)
      setAnchor(null)
      setOpen(false)
      return
    }
    if (!anchor) {
      setAnchor(iso)
      onChange(iso, iso)
      return
    }
    let lo = anchor <= iso ? anchor : iso
    let hi = anchor <= iso ? iso : anchor
    const maxHi = addIsoDays(lo, 30)
    if (hi > maxHi) hi = maxHi
    if (lo < minDate) lo = minDate
    onChange(lo, hi)
    setAnchor(null)
    setOpen(false)
  }

  function clearToOneDay() {
    onChange(minDate, minDate)
    setAnchor(null)
    setOpen(false)
  }

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString('ru-RU', { month: 'long', year: 'numeric' })

  return (
    <div ref={wrapRef} className="relative">
      <label className="block text-sm font-medium">
        Дата визита *
        <button
          type="button"
          className={`${inputClass} mt-1 flex w-full items-center justify-between text-left`}
          onClick={() => setOpen((v) => !v)}
        >
          <span>{display}</span>
          <Calendar className="h-4 w-4 shrink-0 text-stone-400" aria-hidden />
        </button>
      </label>
      {open && (
        <div className="absolute z-20 mt-1 w-full min-w-[280px] rounded-xl border border-stone-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button type="button" className="rounded-lg px-2 py-1 text-sm hover:bg-stone-100" onClick={() => shiftMonth(-1)}>
              ←
            </button>
            <span className="text-sm font-medium capitalize">{monthLabel}</span>
            <button type="button" className="rounded-lg px-2 py-1 text-sm hover:bg-stone-100" onClick={() => shiftMonth(1)}>
              →
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-stone-500">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>
          <div className="mt-1 space-y-1">
            {matrix.map((week, wi) => (
              <div key={wi} className="grid grid-cols-7 gap-1">
                {week.map((iso, di) => {
                  if (!iso) return <span key={di} />
                  const disabled = iso < minDate
                  const selected = inRange(iso)
                  const isEdge = iso === startDate || iso === endDate
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={disabled}
                      onClick={() => pickDay(iso)}
                      className={`min-h-9 rounded-lg text-sm ${
                        disabled ? 'text-stone-300' : selected ? 'bg-pine-700 text-white' : 'hover:bg-pine-50'
                      } ${isEdge && selected ? 'font-semibold ring-1 ring-pine-900' : ''}`}
                    >
                      {iso.slice(8, 10).replace(/^0/, '')}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          {!singleDateOnly && (
            <button
              type="button"
              className="mt-3 w-full rounded-lg border border-stone-200 py-2 text-sm text-stone-700"
              onClick={clearToOneDay}
            >
              Очистить / 1 день
            </button>
          )}
          {singleDateOnly && (
            <p className="mt-2 text-xs text-stone-500">Для такси доступен только один день визита.</p>
          )}
        </div>
      )}
    </div>
  )
}