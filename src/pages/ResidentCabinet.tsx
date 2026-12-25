import { useEffect, useState, type FormEvent } from 'react'
import { LogOut, Megaphone, Plus, Ticket, Car } from 'lucide-react'
import { PhotoField } from '../components/PhotoField'
import { Modal, StatusBadge, inputClass, passStatusLabel, ticketStatusLabel } from '../components/ui'
import { fetchMyResidentSettlements } from '../lib/authApi'
import {
  addVehicle,
  createPass,
  createTicket,
  deleteVehicle,
  expireStalePasses,
  fetchNews,
  fetchPasses,
  fetchTickets,
  fetchVehicles,
  todayIsoDate,
} from '../lib/dataApi'
import { requireSupabase } from '../lib/supabase'
import { TICKET_CATEGORIES, type GuestPass, type NewsItem, type PermanentVehicle, type Ticket as TicketRow } from '../lib/types'
import {
  ensureAppHash,
  parseAppHash,
  residentHashFromTab,
  residentTabFromHash,
  writeAppHash,
  type ResidentTab,
} from '../utils/appHash'
import { formatNewsDateTime, sanitizePlainText } from '../utils/validation'

const SETTLEMENT_KEY = 'proptech.settlementId'

type Membership = Awaited<ReturnType<typeof fetchMyResidentSettlements>>[number]

export function ResidentCabinet({ onLogout }: { onLogout: () => Promise<void> }) {
  const [rows, setRows] = useState<Membership[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(localStorage.getItem(SETTLEMENT_KEY))
  const [tab, setTab] = useState<ResidentTab>(() => residentTabFromHash(parseAppHash()))
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const selected = rows.find((row) => row.settlement_id === selectedId) ?? null
  const needsPick = rows.length > 1 && !selected

  useEffect(() => {
    void fetchMyResidentSettlements()
      .then((data) => {
        setRows(data)
        if (data.length === 1) {
          setSelectedId(data[0].settlement_id)
          localStorage.setItem(SETTLEMENT_KEY, data[0].settlement_id)
        } else if (selectedId && !data.some((row) => row.settlement_id === selectedId)) {
          setSelectedId(null)
        }
        if (data.length === 0) setError('Вас нет в списке. Обратитесь в УК.')
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить профиль'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    ensureAppHash('home')
    const syncTab = () => setTab(residentTabFromHash(parseAppHash()))
    window.addEventListener('hashchange', syncTab)
    syncTab()
    return () => window.removeEventListener('hashchange', syncTab)
  }, [])

  function goTab(next: ResidentTab) {
    writeAppHash(residentHashFromTab(next))
  }

  function selectSettlement(id: string) {
    localStorage.setItem(SETTLEMENT_KEY, id)
    setSelectedId(id)
  }

  return (
    <div className="min-h-svh bg-sand-50 pb-24">
      <header className="border-b border-pine-100 bg-white">
        <div className="mx-auto flex max-w-lg items-start justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-lg font-semibold text-pine-900">{selected ? `КП «${selected.settlement_name}»` : 'Кабинет жителя'}</p>
            {selected && <p className="text-base text-stone-600">Участок №{selected.unit}</p>}
            {rows.length > 1 && selected && (
              <button
                type="button"
                className="mt-1 text-sm text-pine-700 underline"
                onClick={() => {
                  localStorage.removeItem(SETTLEMENT_KEY)
                  setSelectedId(null)
                }}
              >
                Сменить посёлок
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 px-3 py-2"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Выйти
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-5">
        {loading && <p>Загрузка…</p>}
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}

        {needsPick && (
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <h1 className="text-2xl font-semibold text-pine-900">В какой посёлок войти?</h1>
            <div className="mt-4 grid gap-3">
              {rows.map((row) => (
                <button
                  key={row.settlement_id}
                  type="button"
                  onClick={() => selectSettlement(row.settlement_id)}
                  className="rounded-2xl border border-pine-200 px-4 py-4 text-left"
                >
                  <span className="text-lg font-medium">{row.settlement_name}</span>
                  <span className="mt-1 block text-stone-600">Участок №{row.unit}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {selected && tab === 'passes' && <PassesTab membership={selected} onAllNews={() => goTab('news')} />}
        {selected && tab === 'news' && <NewsTab settlementId={selected.settlement_id} />}
        {selected && tab === 'tickets' && <TicketsTab membership={selected} />}
      </main>

      {selected && (
        <nav className="fixed inset-x-0 bottom-0 border-t border-pine-100 bg-white">
          <div className="mx-auto grid max-w-lg grid-cols-3">
            {(
              [
                ['passes', 'Пропуска', Car],
                ['news', 'Новости', Megaphone],
                ['tickets', 'Обращения', Ticket],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => goTab(id)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-sm ${
                  tab === id ? 'font-semibold text-pine-800' : 'text-stone-500'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}

function PassesTab({ membership, onAllNews }: { membership: Membership; onAllNews: () => void }) {
  const [passes, setPasses] = useState<GuestPass[]>([])
  const [vehicles, setVehicles] = useState<PermanentVehicle[]>([])
  const [newsPreview, setNewsPreview] = useState<NewsItem[]>([])
  const [passOpen, setPassOpen] = useState(false)
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    await expireStalePasses(membership.settlement_id)
    const [passRows, vehicleRows, newsRows] = await Promise.all([
      fetchPasses(membership.settlement_id, membership.phone),
      fetchVehicles(membership.settlement_id, membership.phone),
      fetchNews(membership.settlement_id),
    ])
    setPasses(passRows)
    setVehicles(vehicleRows)
    setNewsPreview(newsRows.slice(0, 3))
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [membership.settlement_id, membership.phone])

  return (
    <section className="space-y-5">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <button
        type="button"
        onClick={() => setPassOpen(true)}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-pine-700 text-lg font-medium text-white"
      >
        <Plus className="h-5 w-5" aria-hidden />
        Оформить пропуск на гостя
      </button>

      {newsPreview.length > 0 && (
        <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="text-lg font-semibold text-pine-900">Важные новости</h2>
          {newsPreview.map((item) => (
            <article
              key={item.id}
              className={`rounded-xl p-3 ${item.is_pinned ? 'border border-pine-200 bg-pine-50' : 'bg-sand-50'}`}
            >
              {item.is_pinned && <p className="mb-1 text-xs font-medium text-pine-700">Закреплено</p>}
              <h3 className="font-semibold text-pine-900">{item.title}</h3>
              <p className="mt-1 text-xs text-stone-500">{formatNewsDateTime(item.created_at)}</p>
              <p className="mt-2 line-clamp-2 text-sm text-stone-700">{item.content}</p>
            </article>
          ))}
          <button type="button" onClick={onAllNews} className="text-sm font-medium text-pine-700 underline">
            Все новости →
          </button>
        </section>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-pine-900">Мои пропуска</h2>
        {passes.length === 0 && <p className="text-stone-500">Пропусков пока нет.</p>}
        {passes.map((pass) => {
          const badge = passStatusLabel(pass.status)
          return (
            <article key={pass.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">{pass.is_taxi_or_courier ? 'Такси / Курьер' : pass.plate_number}</p>
                  <p className="text-stone-600">{pass.visit_date}</p>
                  {pass.comment && <p className="mt-1 text-stone-600">{pass.comment}</p>}
                </div>
                <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
              </div>
            </article>
          )
        })}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-pine-900">Мои постоянные авто</h2>
          <button type="button" className="text-pine-700 underline" onClick={() => setVehicleOpen(true)}>
            Добавить
          </button>
        </div>
        {vehicles.map((vehicle) => (
          <article key={vehicle.id} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
            <div>
              <p className="text-lg font-semibold">{vehicle.plate_number}</p>
              {vehicle.model_comment && <p className="text-stone-600">{vehicle.model_comment}</p>}
            </div>
            <button
              type="button"
              className="text-sm text-red-700 underline"
              onClick={() => void deleteVehicle(vehicle.id).then(load)}
            >
              Удалить
            </button>
          </article>
        ))}
      </div>

      {passOpen && (
        <PassModal
          membership={membership}
          onClose={() => setPassOpen(false)}
          onSaved={async () => {
            setPassOpen(false)
            await load()
          }}
        />
      )}
      {vehicleOpen && (
        <VehicleModal
          membership={membership}
          onClose={() => setVehicleOpen(false)}
          onSaved={async () => {
            setVehicleOpen(false)
            await load()
          }}
        />
      )}
    </section>
  )
}

function PassModal({
  membership,
  onClose,
  onSaved,
}: {
  membership: Membership
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [plate, setPlate] = useState('')
  const [taxi, setTaxi] = useState(false)
  const [visitDate, setVisitDate] = useState(todayIsoDate())
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!taxi && !plate.trim()) {
      setError('Укажите госномер или отметьте такси/курьер')
      return
    }
    if (visitDate < todayIsoDate()) {
      setError('Нельзя выбрать прошедшую дату')
      return
    }
    setBusy(true)
    try {
      await createPass({
        settlementId: membership.settlement_id,
        unit: membership.unit,
        phone: membership.phone,
        plate: sanitizePlainText(plate),
        taxi,
        visitDate,
        comment: sanitizePlainText(comment),
      })
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось оформить пропуск')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Пропуск на гостя" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex items-center gap-2 text-base">
          <input type="checkbox" checked={taxi} onChange={(event) => setTaxi(event.target.checked)} />
          Такси / Курьер без номера
        </label>
        {!taxi && (
          <label className="block text-sm font-medium">
            Госномер авто
            <input
              className={inputClass}
              value={plate}
              onChange={(event) => setPlate(event.target.value)}
              required={!taxi}
              maxLength={15}
              placeholder="Например: А123ВС77"
            />
          </label>
        )}
        <label className="block text-sm font-medium">
          Дата визита
          <input
            type="date"
            className={inputClass}
            min={todayIsoDate()}
            value={visitDate}
            onChange={(event) => setVisitDate(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm font-medium">
          Комментарий
          <input
            className={inputClass}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={100}
            placeholder="Например: Курьер Ozon или такси"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60">
          {busy ? 'Отправка...' : 'Создать пропуск'}
        </button>
      </form>
    </Modal>
  )
}

function VehicleModal({
  membership,
  onClose,
  onSaved,
}: {
  membership: Membership
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [plate, setPlate] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!plate.trim()) {
      setError('Укажите госномер')
      return
    }
    setBusy(true)
    try {
      await addVehicle(
        membership.settlement_id,
        membership.unit,
        membership.phone,
        sanitizePlainText(plate),
        sanitizePlainText(comment),
      )
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить авто')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Постоянный автомобиль" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
        <label className="block text-sm font-medium">
          Госномер
          <input
            className={inputClass}
            value={plate}
            onChange={(event) => setPlate(event.target.value)}
            required
            maxLength={15}
            placeholder="Например: А123ВС77"
          />
        </label>
        <label className="block text-sm font-medium">
          Комментарий
          <input
            className={inputClass}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={100}
            placeholder="Например: Курьер Ozon или такси"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60">
          {busy ? 'Сохранение...' : 'Сохранить'}
        </button>
      </form>
    </Modal>
  )
}

function NewsTab({ settlementId }: { settlementId: string }) {
  const [items, setItems] = useState<NewsItem[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    void fetchNews(settlementId)
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [settlementId])

  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold text-pine-900">Новости</h1>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {items.map((item) => (
        <article key={item.id} className={`rounded-2xl p-4 shadow-sm ${item.is_pinned ? 'border border-pine-300 bg-pine-50' : 'bg-white'}`}>
          {item.is_pinned && <p className="mb-1 text-sm font-medium text-pine-700">Закреплено</p>}
          <h2 className="text-lg font-semibold text-pine-900">{item.title}</h2>
          <p className="mt-1 text-sm text-stone-500">{formatNewsDateTime(item.created_at)}</p>
          <p className="mt-2 whitespace-pre-wrap text-base text-stone-700">{item.content}</p>
        </article>
      ))}
    </section>
  )
}

function TicketsTab({ membership }: { membership: Membership }) {
  const [items, setItems] = useState<TicketRow[]>([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setItems(await fetchTickets(membership.settlement_id, membership.phone))
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [membership.settlement_id, membership.phone])

  return (
    <section className="space-y-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-pine-700 text-lg font-medium text-white"
      >
        Сообщить о проблеме
      </button>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {items.map((ticket) => {
        const badge = ticketStatusLabel(ticket.status)
        return (
          <article key={ticket.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-pine-900">{ticket.category}</p>
              <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
            </div>
            <p className="mt-2 text-stone-700">{ticket.description}</p>
            {ticket.photo_base64_or_url && (
              <img src={ticket.photo_base64_or_url} alt="Фото обращения" className="mt-3 max-h-48 rounded-xl object-cover" />
            )}
            {ticket.status === 'done' && (
              <div className="mt-3 rounded-xl bg-pine-50 p-3">
                {ticket.uk_comment && <p>Ответ УК: {ticket.uk_comment}</p>}
                {ticket.uk_photo_base64_or_url && (
                  <img src={ticket.uk_photo_base64_or_url} alt="Фотоотчёт УК" className="mt-2 max-h-48 rounded-xl object-cover" />
                )}
              </div>
            )}
          </article>
        )
      })}
      {open && (
        <TicketModal
          membership={membership}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false)
            await load()
          }}
        />
      )}
    </section>
  )
}

function TicketModal({
  membership,
  onClose,
  onSaved,
}: {
  membership: Membership
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [category, setCategory] = useState<(typeof TICKET_CATEGORIES)[number]>('Дороги/Снег')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const text = sanitizePlainText(description)
    if (!text) {
      setError('Опишите проблему')
      return
    }
    setBusy(true)
    try {
      await createTicket({
        settlementId: membership.settlement_id,
        unit: membership.unit,
        phone: membership.phone,
        category,
        description: text,
        photo,
      })
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Новое обращение" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
        <label className="block text-sm font-medium">
          Категория
          <select className={inputClass} value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
            {TICKET_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Описание
          <textarea
            className={`${inputClass} min-h-28`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            maxLength={1500}
            placeholder="Например: При въезде со стороны леса горит красный сигнал..."
          />
        </label>
        <PhotoField label="Фото с устройства" value={photo} onChange={setPhoto} />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60">
          {busy ? 'Отправка...' : 'Отправить'}
        </button>
      </form>
    </Modal>
  )
}

export async function residentLogout() {
  localStorage.removeItem(SETTLEMENT_KEY)
  await requireSupabase().auth.signOut()
}
