import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Home, List, LogOut, Megaphone, Phone, Plus, Ticket, Trash2 } from 'lucide-react'
import { PhotoField } from '../components/PhotoField'
import { Modal, StatusBadge, inputClass, ticketStatusLabel } from '../components/ui'
import { loadResidentMembershipsAfterAuth, type ResidentMembership } from '../lib/authApi'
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
} from '../lib/dataApi'
import { requireSupabase } from '../lib/supabase'
import { InlineDeleteConfirm } from '../components/InlineDeleteConfirm'
import { CabinetHeader, CabinetMain, CabinetShell } from '../components/CabinetShell'
import { MobileBottomNav } from '../components/MobileBottomNav'
import { PageLoader } from '../components/PageLoader'
import { NewsDetailModal } from '../components/NewsDetailModal'
import { ResidentNewsCard } from '../components/ResidentNewsCard'
import { VisitDateRangePicker } from '../components/VisitDateRangePicker'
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
  isPassCoversDate,
  isPassRelevantForHome,
  passEndDate,
} from '../utils/passDisplay'
import { hasUnreadNews, markNewsTabSeen } from '../utils/newsActivity'
import { hasUnreadUkTicketUpdates, markTicketsTabSeen, readTicketsTabSeenAt, wasTicketUpdatedByUk } from '../utils/ticketActivity'
import { formatNewsDateTime, formatPlateDisplay, sanitizePlainText, sanitizePlateInput } from '../utils/validation'

import {
  clearResidentSettlementId,
  readResidentSettlementId,
  writeResidentSettlementId,
} from '../utils/settlementStorage'

type Membership = ResidentMembership

const RESIDENT_NAV_ITEMS = [
  { id: 'home', label: 'Главная', icon: Home },
  { id: 'passes', label: 'Пропуска', icon: List },
  { id: 'news', label: 'Новости', icon: Megaphone },
  { id: 'tickets', label: 'Обращения', icon: Ticket },
] as const

function ResidentDesktopNav({
  activeId,
  onSelect,
  newsBadge,
  ticketsBadge,
}: {
  activeId: string
  onSelect: (id: string) => void
  newsBadge: boolean
  ticketsBadge: boolean
}) {
  return (
    <nav className="flex flex-nowrap items-center justify-center gap-1.5" aria-label="Разделы">
      {RESIDENT_NAV_ITEMS.map(({ id, label }) => {
        const active = activeId === id
        const badge = (id === 'news' && newsBadge) || (id === 'tickets' && ticketsBadge)
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              active ? 'bg-pine-700 text-white' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            {label}
            {badge && !active && (
              <span
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white"
                aria-hidden
              />
            )}
          </button>
        )
      })}
    </nav>
  )
}

function SectionPageHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <h1 className="text-xl font-semibold text-pine-900">{title}</h1>
      <div className="w-full md:w-auto md:shrink-0">{children}</div>
    </div>
  )
}

const passDeleteButtonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2.5 -mr-2 text-stone-500 transition-colors hover:bg-red-50 hover:text-red-700 active:bg-red-100'

export function ResidentCabinet({ onLogout }: { onLogout: () => Promise<void> }) {
  const [rows, setRows] = useState<Membership[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(() => readResidentSettlementId())
  const [tab, setTab] = useState<ResidentTab>(() => residentTabFromHash(parseAppHash()))
  const [ticketsTabDot, setTicketsTabDot] = useState(false)
  const [newsTabDot, setNewsTabDot] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const selected = rows.find((row) => row.settlement_id === selectedId) ?? null
  const multipleCommunities = rows.length > 1

  useEffect(() => {
    void loadResidentMembershipsAfterAuth()
      .then((data) => {
        setRows(data)
        if (data.length === 1) {
          setSelectedId(data[0].settlement_id)
          writeResidentSettlementId(data[0].settlement_id)
        } else if (data.length > 1) {
          setSelectedId(null)
          clearResidentSettlementId()
          setError('Номер привязан к нескольким сообществам. Обратитесь в УК для уточнения.')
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
    setTab(next)
    writeAppHash(residentHashFromTab(next))
  }

  useEffect(() => {
    if (!selected) return
    if (tab === 'tickets') {
      markTicketsTabSeen(selected.settlement_id, selected.phone)
      setTicketsTabDot(false)
    }
    if (tab === 'news') {
      markNewsTabSeen(selected.settlement_id)
      setNewsTabDot(false)
    }
    if (tab === 'tickets') return
    if (tab === 'news') return
    void Promise.all([
      fetchTickets(selected.settlement_id, selected.phone),
      fetchNews(selected.settlement_id),
    ])
      .then(([tickets, news]) => {
        setTicketsTabDot(hasUnreadUkTicketUpdates(tickets, selected.settlement_id, selected.phone))
        setNewsTabDot(hasUnreadNews(news, selected.settlement_id))
      })
      .catch(() => {
        setTicketsTabDot(false)
        setNewsTabDot(false)
      })
  }, [selected, tab])

  const residentName = selected?.full_name?.trim() || 'Кабинет жителя'

  return (
    <CabinetShell bottomPadUntil="lg">
      <CabinetHeader
        maxWidthClass="mx-auto w-full max-w-6xl px-3 sm:px-6"
        centerFrom="lg"
        leading={
          <p className="min-w-0 text-base font-semibold leading-snug text-pine-900 lg:text-sm">{residentName}</p>
        }
        center={
          selected && !loading ? (
            <ResidentDesktopNav
              activeId={tab}
              onSelect={(id) => goTab(id as ResidentTab)}
              newsBadge={newsTabDot && tab !== 'news'}
              ticketsBadge={ticketsTabDot && tab !== 'tickets'}
            />
          ) : undefined
        }
        actions={
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex shrink-0 min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 px-3 py-2 text-sm"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden />
            Выйти
          </button>
        }
      />

      <CabinetMain>
        {loading && <PageLoader compact label="Загружаем профиль…" />}
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}

        {multipleCommunities && (
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <p className="text-stone-700">Номер привязан к нескольким сообществам. Обратитесь в УК.</p>
          </section>
        )}

        {selected && !multipleCommunities && !loading && tab === 'home' && (
          <HomeTab membership={selected} onAllNews={() => goTab('news')} onAllPasses={() => goTab('passes')} />
        )}
        {selected && !multipleCommunities && !loading && tab === 'passes' && (
          <ResidentPassesTab membership={selected} />
        )}
        {selected && !multipleCommunities && !loading && tab === 'news' && (
          <NewsTab settlementId={selected.settlement_id} />
        )}
        {selected && !multipleCommunities && !loading && tab === 'tickets' && (
          <TicketsTab membership={selected} />
        )}
      </CabinetMain>

      {selected && !loading && (
        <MobileBottomNav
          className="lg:hidden"
          activeId={tab}
          onSelect={(id) => goTab(id as ResidentTab)}
          items={[
            { id: 'home', label: 'Главная', icon: Home },
            { id: 'passes', label: 'Пропуска', icon: List },
            { id: 'news', label: 'Новости', icon: Megaphone, badge: newsTabDot && tab !== 'news' },
            { id: 'tickets', label: 'Обращения', icon: Ticket, badge: ticketsTabDot && tab !== 'tickets' },
          ]}
        />
      )}
    </CabinetShell>
  )
}

function HomeTab({
  membership,
  onAllNews,
  onAllPasses,
}: {
  membership: Membership
  onAllNews: () => void
  onAllPasses: () => void
}) {
  const [passes, setPasses] = useState<GuestPass[]>([])
  const [newsPreview, setNewsPreview] = useState<NewsItem[]>([])
  const [newsDetail, setNewsDetail] = useState<NewsItem | null>(null)
  const [error, setError] = useState('')
  const today = todayIsoDate()

  async function load() {
    const [, passRows, newsRows] = await Promise.all([
      expireStalePasses(membership.settlement_id),
      fetchPasses(membership.settlement_id, membership.phone),
      fetchNews(membership.settlement_id),
    ])
    setPasses(passRows)
    setNewsPreview(newsRows.slice(0, 2))
  }

  const homePasses = passes.filter((pass) => isPassRelevantForHome(pass, today))

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [membership.settlement_id, membership.phone])

  const homeSectionLinkClass =
    'shrink-0 rounded-lg px-2.5 py-1.5 -mr-2.5 text-sm font-medium text-[#1F4E3D] no-underline transition-colors hover:bg-[#1F4E3D]/10'

  return (
    <section className="space-y-5">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}

      {newsPreview.length > 0 && (
        <section className="space-y-2">
          <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
            <h2 className="min-w-0 text-base font-semibold text-pine-900 sm:text-lg">Важные новости</h2>
            <button type="button" onClick={onAllNews} className={homeSectionLinkClass}>
              Все новости →
            </button>
          </div>
          <div className="flex w-full flex-col gap-2">
            {newsPreview.map((item) => (
              <ResidentNewsCard key={item.id} item={item} compact onOpen={setNewsDetail} />
            ))}
          </div>
        </section>
      )}

      <div className="space-y-3">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold text-pine-900 sm:text-lg">Актуальные пропуска</h2>
          <button type="button" onClick={onAllPasses} className={homeSectionLinkClass}>
            Все пропуска →
          </button>
        </div>
        {homePasses.length === 0 && <p className="text-stone-500">Актуальных пропусков нет.</p>}
        {homePasses.map((pass) => (
          <article key={pass.id} className="min-w-0 break-words rounded-2xl bg-white p-4 shadow-sm">
            <p className="break-words text-base font-semibold sm:text-lg">
              {pass.is_taxi_or_courier ? 'Такси / Курьер' : formatPlateDisplay(pass.plate_number)}
            </p>
            <p className="text-stone-600">{formatPassSchedule(pass)}</p>
            {pass.comment && <p className="mt-1 text-stone-600">{pass.comment}</p>}
          </article>
        ))}
      </div>

      {newsDetail && <NewsDetailModal item={newsDetail} onClose={() => setNewsDetail(null)} />}
    </section>
  )
}

type ResidentPassSubTab = 'today' | 'all' | 'permanent'

function ResidentPassesTab({ membership }: { membership: Membership }) {
  const [subTab, setSubTab] = useState<ResidentPassSubTab>('today')
  const [passes, setPasses] = useState<GuestPass[]>([])
  const [vehicles, setVehicles] = useState<PermanentVehicle[]>([])
  const [passOpen, setPassOpen] = useState(false)
  const [confirmDeletePassId, setConfirmDeletePassId] = useState<string | null>(null)
  const [confirmDeleteVehicleId, setConfirmDeleteVehicleId] = useState<string | null>(null)
  const [passNotice, setPassNotice] = useState('')
  const [vehicleNotice, setVehicleNotice] = useState('')
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [error, setError] = useState('')
  const today = todayIsoDate()

  async function load() {
    const [, passRows, vehicleRows] = await Promise.all([
      expireStalePasses(membership.settlement_id),
      fetchPasses(membership.settlement_id, membership.phone),
      fetchVehicles(membership.settlement_id, membership.phone),
    ])
    setPasses(passRows)
    setVehicles(vehicleRows)
  }

  const sortedPasses = useMemo(() => {
    const active = passes.filter((pass) => passEndDate(pass) >= today)
    const past = passes.filter((pass) => passEndDate(pass) < today)
    const byStartDesc = (a: GuestPass, b: GuestPass) => b.visit_date.localeCompare(a.visit_date)
    active.sort(byStartDesc)
    past.sort(byStartDesc)
    return [...active, ...past]
  }, [passes, today])

  const todayPasses = useMemo(
    () => sortedPasses.filter((pass) => isPassCoversDate(pass, today)),
    [sortedPasses, today],
  )

  const visiblePasses = subTab === 'today' ? todayPasses : sortedPasses
  const desktopGuestActive = subTab === 'today' || subTab === 'all'

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [membership.settlement_id, membership.phone])

  const createPassButtonClass =
    'inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl bg-pine-700 px-4 text-base font-medium text-white md:w-auto md:px-5'

  return (
    <section className="space-y-4">
      <SectionPageHeader title="Пропуска">
        {subTab !== 'permanent' ? (
          <button type="button" onClick={() => setPassOpen(true)} className={createPassButtonClass}>
            <Plus className="h-5 w-5 shrink-0" aria-hidden />
            Оформить пропуск
          </button>
        ) : (
          <button type="button" onClick={() => setVehicleOpen(true)} className={createPassButtonClass}>
            <Plus className="h-5 w-5 shrink-0" aria-hidden />
            Добавить авто
          </button>
        )}
      </SectionPageHeader>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <div className="flex flex-nowrap gap-1 lg:hidden">
        {(
          [
            ['today', 'Сегодня'],
            ['permanent', 'Постоянные'],
            ['all', 'Все'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-w-0 flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium sm:text-sm ${
              subTab === id ? 'bg-pine-700 text-white' : 'bg-white text-stone-700 shadow-sm'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mobile-tab-row hidden lg:flex">
        <button
          type="button"
          onClick={() => setSubTab('all')}
          className={`mobile-tab ${desktopGuestActive ? 'bg-pine-700 text-white' : 'bg-white text-stone-700 shadow-sm'}`}
        >
          Разовые и временные
        </button>
        <button
          type="button"
          onClick={() => setSubTab('permanent')}
          className={`mobile-tab ${subTab === 'permanent' ? 'bg-pine-700 text-white' : 'bg-white text-stone-700 shadow-sm'}`}
        >
          Постоянные авто
        </button>
      </div>

      {subTab !== 'permanent' && (
        <div className="space-y-3">
          {passNotice && (
            <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800">{passNotice}</p>
          )}
          {visiblePasses.length === 0 && (
            <p className="text-stone-500">
              {subTab === 'today' ? 'На сегодня пропусков нет.' : 'Пропусков пока нет.'}
            </p>
          )}
          {visiblePasses.map((pass) => {
            const isPast = passEndDate(pass) < today
            const canManage = !isPast
            return (
              <article
                key={pass.id}
                className={`min-w-0 break-words rounded-2xl bg-white p-4 shadow-sm ${isPast ? 'opacity-70' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-lg font-semibold">
                      {pass.is_taxi_or_courier ? 'Такси / Курьер' : formatPlateDisplay(pass.plate_number)}
                    </p>
                    <p className="text-stone-600">{formatPassSchedule(pass)}</p>
                  </div>
                  {canManage && (
                    <div className="shrink-0">
                      {confirmDeletePassId === pass.id ? (
                        <span
                          className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-600"
                          aria-hidden
                        >
                          <Trash2 className="h-5 w-5" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={passDeleteButtonClass}
                          aria-label="Удалить пропуск"
                          onClick={() => setConfirmDeletePassId(pass.id)}
                        >
                          <Trash2 className="h-5 w-5" aria-hidden />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {pass.comment && <p className="mt-1 text-stone-600">{pass.comment}</p>}
                {isPast && <p className="mt-1 text-xs text-stone-500">Срок действия истёк</p>}
                {canManage && confirmDeletePassId === pass.id && (
                  <InlineDeleteConfirm
                    active
                    layout="strip"
                    confirmLabel="Удалить"
                    onConfirm={() =>
                      void deletePass(pass.id)
                        .then(load)
                        .then(() => setConfirmDeletePassId(null))
                    }
                    onCancel={() => setConfirmDeletePassId(null)}
                  />
                )}
              </article>
            )
          })}
        </div>
      )}

      {subTab === 'permanent' && (
        <div className="space-y-3">
          {vehicleNotice && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{vehicleNotice}</p>
          )}
          {vehicles.length === 0 && <p className="text-stone-500">Постоянных авто нет.</p>}
          {vehicles.map((vehicle) => (
            <article key={vehicle.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold">{formatPlateDisplay(vehicle.plate_number)}</p>
                  {vehicle.model_comment && <p className="text-stone-600">{vehicle.model_comment}</p>}
                </div>
                <div className="shrink-0">
                  {confirmDeleteVehicleId === vehicle.id ? (
                    <span
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-600"
                      aria-hidden
                    >
                      <Trash2 className="h-5 w-5" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={passDeleteButtonClass}
                      aria-label="Удалить автомобиль"
                      onClick={() => setConfirmDeleteVehicleId(vehicle.id)}
                    >
                      <Trash2 className="h-5 w-5" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
              {confirmDeleteVehicleId === vehicle.id && (
                <InlineDeleteConfirm
                  active
                  layout="strip"
                  confirmLabel="Удалить"
                  onConfirm={() =>
                    void deleteVehicle(vehicle.id)
                      .then(load)
                      .then(() => setConfirmDeleteVehicleId(null))
                  }
                  onCancel={() => setConfirmDeleteVehicleId(null)}
                />
              )}
            </article>
          ))}
        </div>
      )}

      {passOpen && (
        <PassModal
          membership={membership}
          onClose={() => setPassOpen(false)}
          onSaved={async (message) => {
            setPassOpen(false)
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
            setVehicleNotice('Постоянное авто добавлено')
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
  onSaved: (message: string) => Promise<void>
}) {
  const today = todayIsoDate()
  const [plate, setPlate] = useState('')
  const [taxi, setTaxi] = useState(false)
  const [visitStart, setVisitStart] = useState(today)
  const [visitEnd, setVisitEnd] = useState(today)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const plateLen = sanitizePlainText(plate).length
  const commentLen = sanitizePlainText(comment).length
  const maxEnd = addIsoDays(visitStart, 30)
  const periodOk = visitEnd >= visitStart && visitEnd <= maxEnd
  const canSubmit = taxi ? commentLen >= 10 && !busy : plateLen >= 4 && !busy && periodOk

  function onDatesChange(start: string, end: string) {
    setVisitStart(start)
    setVisitEnd(end)
  }

  function onTaxiToggle(checked: boolean) {
    setTaxi(checked)
    if (checked) setVisitEnd(visitStart)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    if (visitStart < today) {
      setError('Нельзя выбрать прошедшую дату')
      return
    }
    const validUntil = visitEnd
    if (validUntil > maxEnd) {
      setError('Период не может быть дольше 30 дней')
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
        visitDate: visitStart,
        validUntil,
        comment: sanitizePlainText(comment),
      })
      await onSaved('Пропуск оформлен')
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
          <input type="checkbox" checked={taxi} onChange={(event) => onTaxiToggle(event.target.checked)} />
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
        <VisitDateRangePicker
          minDate={today}
          startDate={visitStart}
          endDate={visitEnd}
          singleDateOnly={taxi}
          onChange={onDatesChange}
        />
        {!taxi && (
          <p className="text-xs text-stone-500">
            Можно оформить на 1 день или на период до 30 дней (например, для ремонтной бригады)
          </p>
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
            placeholder={taxi ? 'Например: Курьер Ozon, белая машина без номера' : 'Тип машины, цвет и т.д.'}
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
  const [detail, setDetail] = useState<NewsItem | null>(null)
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
          <ResidentNewsCard key={item.id} item={item} compact onOpen={setDetail} />
        ))}
      </div>
      {detail && <NewsDetailModal item={detail} onClose={() => setDetail(null)} />}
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
      <SectionPageHeader title="Обращения">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[42px] w-full items-center justify-center rounded-2xl bg-pine-700 px-4 text-base font-medium text-white md:w-auto md:px-5"
        >
          Сообщить о проблеме
        </button>
      </SectionPageHeader>
      <a
        href={`tel:${EMERGENCY_DISPATCH_TEL}`}
        className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-red-900 transition-colors hover:bg-red-100 active:bg-red-200"
      >
        <div className="min-w-0">
          <p className="text-lg font-semibold">Аварийный звонок диспетчеру</p>
          <p className="mt-1 text-sm text-red-800">Для срочных ЧП: прорыв воды, свет, шлагбаум</p>
          <p className="mt-2 text-base font-medium">{EMERGENCY_DISPATCH_DISPLAY}</p>
        </div>
        <Phone className="h-6 w-6 shrink-0 text-red-800" aria-hidden />
      </a>
      {createdNotice && (
        <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-medium text-emerald-800">
          Обращение отправлено
        </p>
      )}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {items.map((ticket) => {
        const badge = ticketStatusLabel(ticket.status)
        const showUpdated = wasTicketUpdatedByUk(ticket, ticketsSeenAt)
        return (
          <article key={ticket.id} className="relative min-w-0 break-words rounded-2xl bg-white p-4 pt-5 shadow-sm">
            <div className="absolute right-3 top-3 flex max-w-[55%] flex-col items-end gap-1">
              {showUpdated && <StatusBadge tone="amber">Обновлён статус</StatusBadge>}
              <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
            </div>
            <p className="pr-28 font-semibold text-pine-900">Обращение</p>
            <p className="mt-1 text-sm text-stone-500">{formatNewsDateTime(ticket.created_at)}</p>
            <p className="mt-2 break-words text-stone-700">{ticket.description}</p>
            {ticket.photo_base64_or_url && (
              <img
                src={ticket.photo_base64_or_url}
                alt="Фото обращения"
                className="mt-3 h-28 w-full max-w-[12rem] rounded-xl object-cover sm:h-32 md:max-h-48 md:max-w-sm"
              />
            )}
            {ticket.status === 'done' && (
              <div className="mt-3 rounded-xl bg-pine-50 p-3">
                {ticket.uk_comment && <p className="break-words">Ответ УК: {ticket.uk_comment}</p>}
                {ticket.uk_photo_base64_or_url && (
                  <img
                    src={ticket.uk_photo_base64_or_url}
                    alt="Фотоотчёт УК"
                    className="mt-2 h-28 w-full max-w-[12rem] rounded-xl object-cover sm:h-32 md:max-h-48 md:max-w-sm"
                  />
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
  clearResidentSettlementId()
  await requireSupabase().auth.signOut()
}
