import { useEffect, useState, type FormEvent } from 'react'
import { LogOut, Megaphone, Plus, Ticket, Car } from 'lucide-react'
import { PhotoField } from '../components/PhotoField'
import { Modal, StatusBadge, inputClass, passStatusLabel, ticketStatusLabel } from '../components/ui'
import { fetchMyResidentSettlements } from '../lib/authApi'
import {
  addVehicle,
  createPass,
  createTicket,
  deletePass,
  deleteVehicle,
  expireStalePasses,
  fetchNews,
  fetchPasses,
  fetchTickets,
  fetchVehicles,
  rateTicket,
  todayIsoDate,
  updatePass,
} from '../lib/dataApi'
import { requireSupabase } from '../lib/supabase'
import { ResidentNewsCard } from '../components/ResidentNewsCard'
import type { GuestPass, NewsItem, PermanentVehicle, Ticket as TicketRow } from '../lib/types'
import {
  ensureAppHash,
  parseAppHash,
  residentHashFromTab,
  residentTabFromHash,
  writeAppHash,
  type ResidentTab,
} from '../utils/appHash'
import {
  addIsoDays,
  formatPassSchedule,
  isPassRelevantForHome,
} from '../utils/passDisplay'
import { hasUnreadUkTicketUpdates, markTicketsTabSeen, readTicketsTabSeenAt, wasTicketUpdatedByUk } from '../utils/ticketActivity'
import { formatNewsDateTime, sanitizePlainText, sanitizePlateInput } from '../utils/validation'

const SETTLEMENT_KEY = 'proptech.settlementId'

type Membership = Awaited<ReturnType<typeof fetchMyResidentSettlements>>[number]

export function ResidentCabinet({ onLogout }: { onLogout: () => Promise<void> }) {
  const [rows, setRows] = useState<Membership[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(localStorage.getItem(SETTLEMENT_KEY))
  const [tab, setTab] = useState<ResidentTab>(() => residentTabFromHash(parseAppHash()))
  const [ticketsTabDot, setTicketsTabDot] = useState(false)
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

  useEffect(() => {
    if (!selected) return
    if (tab === 'tickets') {
      markTicketsTabSeen(selected.settlement_id, selected.phone)
      setTicketsTabDot(false)
      return
    }
    void fetchTickets(selected.settlement_id, selected.phone)
      .then((rows) => {
        setTicketsTabDot(hasUnreadUkTicketUpdates(rows, selected.settlement_id, selected.phone))
      })
      .catch(() => setTicketsTabDot(false))
  }, [selected, tab])

  return (
    <div className="min-h-svh bg-sand-50 pb-24">
      <header className="border-b border-pine-100 bg-white">
        <div className="mx-auto flex max-w-lg items-start justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-lg font-semibold text-pine-900">{selected ? `КП «${selected.settlement_name}»` : 'Кабинет жителя'}</p>
            {selected && <p className="text-base text-stone-600">Участок №{selected.unit}</p>}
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
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-sm ${
                  tab === id ? 'font-semibold text-pine-800' : 'text-stone-500'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden />
                {label}
                {id === 'tickets' && ticketsTabDot && tab !== 'tickets' && (
                  <span
                    className="absolute right-[calc(50%-1.75rem)] top-2 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white"
                    aria-hidden
                  />
                )}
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
  const [editingPass, setEditingPass] = useState<GuestPass | null>(null)
  const [confirmDeletePassId, setConfirmDeletePassId] = useState<string | null>(null)
  const [passNotice, setPassNotice] = useState('')
  const [vehicleNotice, setVehicleNotice] = useState('')
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [error, setError] = useState('')
  const today = todayIsoDate()

  async function load() {
    await expireStalePasses(membership.settlement_id)
    const [passRows, vehicleRows, newsRows] = await Promise.all([
      fetchPasses(membership.settlement_id, membership.phone),
      fetchVehicles(membership.settlement_id, membership.phone),
      fetchNews(membership.settlement_id),
    ])
    setPasses(passRows)
    setVehicles(vehicleRows)
    setNewsPreview(newsRows.slice(0, 2))
  }

  const homePasses = passes.filter((pass) => isPassRelevantForHome(pass, today))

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
        Оформить пропуск
      </button>
      {passNotice && (
        <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800">{passNotice}</p>
      )}

      {newsPreview.length > 0 && (
        <section className="space-y-2 rounded-2xl bg-white p-3 shadow-sm">
          <h2 className="text-lg font-semibold text-pine-900">Важные новости</h2>
          <div className="flex w-full flex-col gap-2">
            {newsPreview.map((item) => (
              <ResidentNewsCard key={item.id} item={item} compact />
            ))}
          </div>
          <button type="button" onClick={onAllNews} className="text-sm font-medium text-pine-700 underline">
            Все новости →
          </button>
        </section>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-pine-900">Мои пропуска</h2>
        {homePasses.length === 0 && <p className="text-stone-500">Актуальных пропусков нет.</p>}
        {homePasses.map((pass) => {
          const badge = passStatusLabel(pass.status)
          const canManage = pass.status === 'active'
          return (
            <article key={pass.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">{pass.is_taxi_or_courier ? 'Такси / Курьер' : pass.plate_number}</p>
                  <p className="text-stone-600">{formatPassSchedule(pass)}</p>
                  {pass.comment && <p className="mt-1 text-stone-600">{pass.comment}</p>}
                </div>
                <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
              </div>
              {canManage && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  <button type="button" className="text-pine-700 underline" onClick={() => setEditingPass(pass)}>
                    Изменить
                  </button>
                  {confirmDeletePassId === pass.id ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="rounded-lg bg-red-600 px-2 py-1 text-white"
                        onClick={() =>
                          void deletePass(pass.id)
                            .then(load)
                            .then(() => setConfirmDeletePassId(null))
                        }
                      >
                        Да, удалить
                      </button>
                      <button type="button" className="underline" onClick={() => setConfirmDeletePassId(null)}>
                        Отмена
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="text-red-700 underline" onClick={() => setConfirmDeletePassId(pass.id)}>
                      Удалить
                    </button>
                  )}
                </div>
              )}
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
        {vehicleNotice && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{vehicleNotice}</p>
        )}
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

      {(passOpen || editingPass) && (
        <PassModal
          membership={membership}
          existing={editingPass}
          onClose={() => {
            setPassOpen(false)
            setEditingPass(null)
          }}
          onSaved={async (message) => {
            setPassOpen(false)
            setEditingPass(null)
            setPassNotice(message)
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
            setVehicleNotice('Постоянный пропуск добавлен')
            await load()
          }}
        />
      )}
    </section>
  )
}

function PassModal({
  membership,
  existing,
  onClose,
  onSaved,
}: {
  membership: Membership
  existing: GuestPass | null
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const today = todayIsoDate()
  const [plate, setPlate] = useState(existing?.plate_number ?? '')
  const [taxi, setTaxi] = useState(existing?.is_taxi_or_courier ?? false)
  const [periodMode, setPeriodMode] = useState(
    Boolean(existing?.valid_until && existing.valid_until !== existing.visit_date),
  )
  const [visitStart, setVisitStart] = useState(existing?.visit_date ?? today)
  const [visitEnd, setVisitEnd] = useState(existing?.valid_until ?? existing?.visit_date ?? today)
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const plateLen = sanitizePlainText(plate).length
  const commentLen = sanitizePlainText(comment).length
  const maxEnd = addIsoDays(visitStart, 30)
  const canSubmit = taxi
    ? commentLen >= 10 && !busy
    : plateLen >= 4 && !busy && (!periodMode || (visitEnd >= visitStart && visitEnd <= maxEnd))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    if (visitStart < today) {
      setError('Нельзя выбрать прошедшую дату')
      return
    }
    const validUntil = periodMode ? visitEnd : visitStart
    if (periodMode && validUntil > maxEnd) {
      setError('Период не может быть дольше 30 дней')
      return
    }
    setBusy(true)
    try {
      const payload = {
        plate: sanitizePlainText(plate),
        taxi,
        visitDate: visitStart,
        validUntil,
        comment: sanitizePlainText(comment),
      }
      if (existing) {
        await updatePass({ id: existing.id, ...payload })
      } else {
        await createPass({
          settlementId: membership.settlement_id,
          unit: membership.unit,
          phone: membership.phone,
          ...payload,
        })
      }
      const label = taxi ? 'Такси' : sanitizePlainText(plate)
      await onSaved(`Пропуск по машине ${label} оформлен`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось оформить пропуск')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={existing ? 'Изменить пропуск' : 'Пропуск на гостя'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex items-center gap-2 text-base">
          <input type="checkbox" checked={taxi} onChange={(event) => setTaxi(event.target.checked)} />
          Такси / Курьер без номера
        </label>
        {!taxi && (
          <label className="block text-sm font-medium">
            Госномер авто * (минимум 4 символа)
            <input
              className={inputClass}
              value={plate}
              onChange={(event) => setPlate(sanitizePlateInput(event.target.value))}
              required={!taxi}
              minLength={4}
              maxLength={15}
              placeholder="Например: А123ВС77 или AA-123-AA (от 5 символов)"
            />
          </label>
        )}
        <p className="text-xs text-stone-500">
          Можно оформить на 1 день или на период до 30 дней (например, для ремонтной бригады)
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={periodMode} onChange={(event) => setPeriodMode(event.target.checked)} />
          Период (дата начала и окончания)
        </label>
        <label className="block text-sm font-medium">
          {periodMode ? 'Дата начала' : 'Дата визита'}
          <input
            type="date"
            className={inputClass}
            min={today}
            value={visitStart}
            onChange={(event) => {
              setVisitStart(event.target.value)
              if (!periodMode) setVisitEnd(event.target.value)
            }}
            required
          />
        </label>
        {periodMode && (
          <label className="block text-sm font-medium">
            Дата окончания
            <input
              type="date"
              className={inputClass}
              min={visitStart}
              max={maxEnd}
              value={visitEnd}
              onChange={(event) => setVisitEnd(event.target.value)}
              required
            />
          </label>
        )}
        <label className="block text-sm font-medium">
          {taxi ? 'Комментарий для КПП *' : 'Комментарий'}
          <input
            className={inputClass}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            required={taxi}
            minLength={taxi ? 10 : undefined}
            maxLength={100}
            placeholder={
              taxi
                ? 'Например: Курьер Ozon, белая машина без номера'
                : 'Например: Белый фургон или марка/цвет машины для быстрого опознания на КПП'
            }
          />
        </label>
        {taxi && commentLen < 10 && <p className="text-xs text-stone-500">Минимум 10 символов в комментарии для такси/курьера</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={!canSubmit} className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60">
          {busy ? 'Отправка...' : 'Оформить пропуск'}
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

  const plateLen = sanitizePlainText(plate).length
  const canSave = plateLen >= 4 && !busy

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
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
          Госномер *
          <span className="text-xs font-normal text-stone-500"> (минимум 4 символа)</span>
          <input
            className={inputClass}
            value={plate}
            onChange={(event) => setPlate(sanitizePlateInput(event.target.value))}
            required
            minLength={4}
            maxLength={15}
            placeholder="Например: А123ВС77 или AA-123-AA (от 5 символов)"
          />
        </label>
        <label className="block text-sm font-medium">
          Комментарий
          <input
            className={inputClass}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={100}
            placeholder="Например: Белый VW Polo"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={!canSave} className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60">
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
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold text-pine-900">Новости</h1>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <div className="flex w-full flex-col gap-2">
        {items.map((item) => (
          <ResidentNewsCard key={item.id} item={item} compact />
        ))}
      </div>
    </section>
  )
}

const EMERGENCY_DISPATCH_TEL = '+74951234567'
const EMERGENCY_DISPATCH_DISPLAY = '+7 (495) 123-45-67'

function TicketsTab({ membership }: { membership: Membership }) {
  const [items, setItems] = useState<TicketRow[]>([])
  const [open, setOpen] = useState(false)
  const [createdNotice, setCreatedNotice] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setItems(await fetchTickets(membership.settlement_id, membership.phone))
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [membership.settlement_id, membership.phone])

  const ticketsSeenAt = readTicketsTabSeenAt(membership.settlement_id, membership.phone)

  return (
    <section className="space-y-4">
      <a
        href={`tel:${EMERGENCY_DISPATCH_TEL}`}
        className="block rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-red-900"
      >
        <p className="text-lg font-semibold">Аварийный звонок диспетчеру</p>
        <p className="mt-1 text-sm text-red-800">Для срочных ЧП: прорыв воды, свет, шлагбаум</p>
        <p className="mt-2 text-base font-medium">{EMERGENCY_DISPATCH_DISPLAY}</p>
      </a>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-pine-700 text-lg font-medium text-white"
      >
        Сообщить о проблеме
      </button>
      {createdNotice && (
        <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800">
          Обращение создано, спасибо! Обновление статуса появится в этом разделе
        </p>
      )}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {items.map((ticket) => {
        const badge = ticketStatusLabel(ticket.status)
        const showUpdated = wasTicketUpdatedByUk(ticket, ticketsSeenAt)
        return (
          <article key={ticket.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold text-pine-900">Обращение</p>
              <div className="flex flex-wrap items-center gap-2">
                {showUpdated && <StatusBadge tone="amber">Обновлён статус</StatusBadge>}
                <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
              </div>
            </div>
            <p className="mt-1 text-sm text-stone-500">{formatNewsDateTime(ticket.created_at)}</p>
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
            <TicketRatingBlock ticket={ticket} onRated={() => void load()} />
          </article>
        )
      })}
      {open && (
        <TicketModal
          membership={membership}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false)
            setCreatedNotice(true)
            await load()
          }}
        />
      )}
    </section>
  )
}

function TicketRatingBlock({ ticket, onRated }: { ticket: TicketRow; onRated: () => void }) {
  const [stars, setStars] = useState<number | null>(null)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [thanks, setThanks] = useState(false)

  if (ticket.rating != null) {
    return (
      <p className="mt-3 text-sm text-stone-700">
        Ваша оценка: ★ {ticket.rating}/5
        {ticket.rating_comment ? ` — ${ticket.rating_comment}` : ''}
      </p>
    )
  }
  if (ticket.status !== 'done') return null
  if (thanks) return <p className="mt-3 text-sm font-medium text-emerald-700">Спасибо за оценку</p>

  return (
    <div className="mt-3 rounded-xl border border-stone-200 p-3">
      <p className="text-sm font-medium text-stone-800">Оцените выполнение</p>
      <div className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            className={`text-2xl ${stars && stars >= value ? 'text-amber-500' : 'text-stone-300'}`}
            onClick={() => setStars(value)}
            aria-label={`${value} звёзд`}
          >
            ★
          </button>
        ))}
      </div>
      {stars != null && stars <= 3 && (
        <label className="mt-3 block text-sm font-medium">
          Что именно не устроило? Подскажите, как нам стать лучше
          <textarea
            className={`${inputClass} mt-1 min-h-20`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={300}
            placeholder="Например: Долго ждали мастера или проблема решена не полностью"
          />
        </label>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button
        type="button"
        disabled={stars == null || busy}
        className="mt-3 rounded-xl bg-pine-700 px-3 py-2 text-sm text-white disabled:opacity-60"
        onClick={() => {
          if (stars == null) return
          setBusy(true)
          void rateTicket(ticket.id, stars, stars <= 3 ? sanitizePlainText(comment) || null : null)
            .then(() => {
              setThanks(true)
              onRated()
            })
            .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось отправить оценку'))
            .finally(() => setBusy(false))
        }}
      >
        {busy ? 'Отправка...' : 'Отправить оценку'}
      </button>
    </div>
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
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const descLen = sanitizePlainText(description).length
  const canSend = descLen >= 15 && !busy

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const text = sanitizePlainText(description)
    if (text.length < 15) {
      setError('Опишите проблему не короче 15 символов')
      return
    }
    setBusy(true)
    try {
      await createTicket({
        settlementId: membership.settlement_id,
        unit: membership.unit,
        phone: membership.phone,
        category: 'Обращение',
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
          <span className="flex items-baseline justify-between gap-2">
            Описание *
            <span className="text-xs font-normal text-stone-500">
              {description.length} / 1000
            </span>
          </span>
          <textarea
            className={`${inputClass} min-h-28`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            minLength={15}
            maxLength={1000}
            placeholder="Например: При въезде со стороны леса горит красный сигнал..."
          />
        </label>
        {!canSend && !busy && (
          <p className="text-xs text-stone-500">Минимум 15 символов в описании для отправки</p>
        )}
        <PhotoField label="Фото (необязательно)" value={photo} onChange={setPhoto} variant="attachButton" />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={!canSend}
          className="min-h-12 w-full rounded-xl bg-pine-700 text-white disabled:opacity-60"
        >
          {busy ? 'Отправка...' : 'Отправить обращение'}
        </button>
      </form>
    </Modal>
  )
}

export async function residentLogout() {
  localStorage.removeItem(SETTLEMENT_KEY)
  await requireSupabase().auth.signOut()
}
