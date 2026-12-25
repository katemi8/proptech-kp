import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Building2,
  Car,
  ClipboardList,
  Copy,
  List,
  LogOut,
  Megaphone,
  Plus,
  Search,
  User,
  Users,
} from 'lucide-react'
import { NewsBadgeTag } from '../components/NewsBadgeTag'
import { PhotoField } from '../components/PhotoField'
import { Modal, StatusBadge, inputClass, ticketStatusLabel } from '../components/ui'
import { fetchMyUkSettlements } from '../lib/authApi'
import {
  createSettlement,
  deleteNews,
  deleteWhitelistResident,
  updateNews,
  fetchNews,
  fetchPasses,
  fetchTickets,
  fetchVehicles,
  fetchWhitelist,
  importWhitelist,
  communityInviteUrl,
  resetResidentPassword,
  setNewsPinned,
  todayIsoDate,
  updateTicket,
} from '../lib/dataApi'
import { requireSupabase } from '../lib/supabase'
import {
  type GuestPass,
  type NewsItem,
  type PermanentVehicle,
  type Ticket,
  type TicketStatus,
  type WhitelistResident,
} from '../lib/types'
import { InlineDeleteConfirm } from '../components/InlineDeleteConfirm'
import { ResidentInviteCard } from '../components/ResidentInviteCard'
import { ResidentInviteCopyButton } from '../components/ResidentInviteCopyButton'
import { SuccessNotice } from '../components/SuccessNotice'
import { UkGettingStartedChecklist } from '../components/UkGettingStartedChecklist'
import { UkAddResidentForm, UkPublishNewsForm } from '../components/ukQuickForms'
import { parseWhitelistPaste } from '../lib/csvWhitelist'
import { buildWhitelistNameMap, residentDisplayName } from '../utils/whitelistLookup'
import {
  encodeNewsBody,
  NEWS_BADGE_OPTIONS,
  parseNewsBody,
  type NewsBadgeKind,
} from '../utils/newsBadge'
import {
  ensureAppHash,
  parseAppHash,
  ukHashFromTab,
  ukTabFromHash,
  writeAppHash,
  type UkTab,
  type UkNavOptions,
} from '../utils/appHash'
import { passMatchesUkSearch, vehicleMatchesUkSearch } from '../utils/passSearch'
import { formatUnitLabel } from '../utils/unitDisplay'
import { markInviteCopied } from '../utils/ukOnboarding'
import {
  formatPassSchedule,
  isPassCoversDate,
} from '../utils/passDisplay'
import {
  formatNewsDateTime,
  formatPhoneDisplay,
  sanitizePlainText,
} from '../utils/validation'
import { downloadWhitelistSampleCsv, showResidentsOnboarding } from '../utils/ukOnboarding'
import {
  clearUkSettlementId,
  readUkSettlementId,
  writeUkSettlementId,
} from '../utils/settlementStorage'

type UkSettlement = Awaited<ReturnType<typeof fetchMyUkSettlements>>[number]

export function UkCabinet({ onLogout }: { onLogout: () => Promise<void> }) {
  const [settlements, setSettlements] = useState<UkSettlement[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(() => readUkSettlementId())
  const [tab, setTab] = useState<UkTab>(() => ukTabFromHash(parseAppHash()))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newsFormFocus, setNewsFormFocus] = useState(false)
  const [checklistRefresh, setChecklistRefresh] = useState(0)
  const [passSubTab, setPassSubTab] = useState<'today' | 'all' | 'permanent'>('today')
  const [ticketFilterBoot, setTicketFilterBoot] = useState<'all' | TicketStatus | null>(null)
  const [loading, setLoading] = useState(true)

  const selected = settlements.find((row) => row.settlement_id === selectedId) ?? null

  async function settlementDataScore(settlementId: string): Promise<number> {
    const [whitelist, news, tickets] = await Promise.all([
      fetchWhitelist(settlementId),
      fetchNews(settlementId),
      fetchTickets(settlementId),
    ])
    return whitelist.length + news.length + tickets.length
  }

  async function resolveUkSettlementId(
    rows: UkSettlement[],
    preferId: string | null,
  ): Promise<string | null> {
    if (rows.length === 0) return null

    if (preferId && rows.some((row) => row.settlement_id === preferId)) {
      try {
        const preferScore = await settlementDataScore(preferId)
        if (preferScore > 0 || rows.length === 1) return preferId
      } catch {
        return preferId
      }
    }

    let bestId = rows[0].settlement_id
    let bestScore = -1
    for (const row of rows) {
      try {
        const score = await settlementDataScore(row.settlement_id)
        if (score > bestScore) {
          bestScore = score
          bestId = row.settlement_id
        }
      } catch {
        /* ignore settlement probe errors */
      }
    }
    return bestId
  }

  async function reloadSettlements(preferId?: string) {
    const rows = await fetchMyUkSettlements()
    setSettlements(rows)
    const nextId = await resolveUkSettlementId(rows, preferId ?? selectedId)
    if (nextId) {
      setSelectedId(nextId)
      writeUkSettlementId(nextId)
    } else {
      setSelectedId(null)
    }
  }

  useEffect(() => {
    void reloadSettlements()
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить сообщества'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    ensureAppHash('home')
    const syncTab = () => setTab(ukTabFromHash(parseAppHash()))
    window.addEventListener('hashchange', syncTab)
    syncTab()
    return () => window.removeEventListener('hashchange', syncTab)
  }, [])

  function goTab(next: UkTab) {
    writeAppHash(ukHashFromTab(next))
  }

  function navigateUk(tab: UkTab, options?: UkNavOptions & { focusNewsForm?: boolean }) {
    goTab(tab)
    if (options?.focusNewsForm) setNewsFormFocus(true)
    if (options?.passSubTab) setPassSubTab(options.passSubTab)
    if (options?.ticketFilter) setTicketFilterBoot(options.ticketFilter)
  }

  function bumpChecklist() {
    setChecklistRefresh((value) => value + 1)
  }

  async function copyInvite() {
    if (!selected) return
    await navigator.clipboard.writeText(communityInviteUrl(selected.settlement_id))
    setNotice('Ссылка на сервис скопирована')
  }

  return (
    <div className="min-h-svh bg-sand-50">
      <header className="border-b border-pine-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 font-semibold text-pine-900">
            <Building2 className="h-5 w-5" aria-hidden />
            Кабинет УК
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              className="rounded-xl border border-stone-300 bg-white px-3 py-2"
              value={selectedId ?? ''}
              onChange={(event) => {
                setSelectedId(event.target.value)
                writeUkSettlementId(event.target.value)
              }}
            >
              {settlements.length === 0 && <option value="">Нет сообществ</option>}
              {settlements.map((row) => (
                <option key={row.settlement_id} value={row.settlement_id}>
                  {row.settlement_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-pine-700 px-3 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" aria-hidden />
              + Новое сообщество
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={() => void copyInvite()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-3 py-2 text-sm disabled:opacity-50"
            >
              <Copy className="h-4 w-4" aria-hidden />
              Скопировать ссылку на сервис
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Выйти
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {loading && <p>Загрузка…</p>}
        {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
        {notice && <div className="mb-4"><SuccessNotice>{notice}</SuccessNotice></div>}

        {!loading && !selected && (
          <section className="rounded-3xl bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-semibold text-pine-900">Создайте первое сообщество</h1>
            <p className="mt-2 text-stone-600">После создания появится приветственная новость и ссылка для жителей.</p>
          </section>
        )}

        {selected && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
              {(
                [
                  ['kpp', 'Главная', Car],
                  ['passes', 'Пропуска', List],
                  ['residents', 'Жители', Users],
                  ['news', 'Новости', Megaphone],
                  ['tickets', 'Обращения', ClipboardList],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => goTab(id)}
                  className={`inline-flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-medium ${
                    tab === id ? 'bg-pine-700 text-white' : 'bg-white text-stone-700 shadow-sm'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>

            {tab === 'kpp' && (
              <HomePanel
                settlementId={selected.settlement_id}
                settlementName={selected.settlement_name}
                onNavigate={navigateUk}
                onNotice={setNotice}
                checklistRefresh={checklistRefresh}
                onChecklistBump={bumpChecklist}
              />
            )}
            {tab === 'passes' && (
              <PassesPanel settlementId={selected.settlement_id} subTab={passSubTab} onSubTabChange={setPassSubTab} />
            )}
            {tab === 'residents' && (
              <ResidentsPanel
                settlementId={selected.settlement_id}
                settlementName={selected.settlement_name}
                onNotice={setNotice}
              />
            )}
            {tab === 'news' && (
              <NewsPanel
                settlementId={selected.settlement_id}
                focusForm={newsFormFocus}
                onFocusConsumed={() => setNewsFormFocus(false)}
                onNotice={setNotice}
              />
            )}
            {tab === 'tickets' && (
              <TicketsPanel
                settlementId={selected.settlement_id}
                initialFilter={ticketFilterBoot}
                onFilterConsumed={() => setTicketFilterBoot(null)}
              />
            )}
          </>
        )}
      </main>

      {createOpen && (
        <CreateSettlementModal
          onClose={() => setCreateOpen(false)}
          onCreated={async (id) => {
            setCreateOpen(false)
            setNotice('Сообщество создано')
            await reloadSettlements(id)
          }}
        />
      )}
    </div>
  )
}

function CreateSettlementModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (id: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [contacts, setContacts] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const cleanName = sanitizePlainText(name)
    const cleanContacts = sanitizePlainText(contacts)
    if (!cleanName || !cleanContacts) {
      setError('Укажите название и контакты УК')
      return
    }
    setBusy(true)
    try {
      const created = await createSettlement(cleanName, cleanContacts)
      await onCreated(created.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать сообщество')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Новое сообщество" onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <label className="block text-sm font-medium">
          Название сообщества *
          <input
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            placeholder="Например: Сосновый берег"
          />
        </label>
        <label className="block text-sm font-medium">
          Контакты УК для жителей *
          <input
            className={inputClass}
            value={contacts}
            onChange={(event) => setContacts(event.target.value)}
            required
            maxLength={100}
            placeholder="Например: +7 (495) 000-00-00"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60">
          {busy ? 'Сохранение...' : 'Создать'}
        </button>
      </form>
    </Modal>
  )
}

type HomeModal = 'resident' | 'news' | 'invite' | null

function HomePanel({
  settlementId,
  settlementName,
  onNavigate,
  onNotice,
  checklistRefresh,
  onChecklistBump,
}: {
  settlementId: string
  settlementName: string
  onNavigate: (tab: UkTab, options?: UkNavOptions) => void
  onNotice: (message: string) => void
  checklistRefresh: number
  onChecklistBump: () => void
}) {
  const [modal, setModal] = useState<HomeModal>(null)
  const [carsToday, setCarsToday] = useState(0)
  const [newTickets, setNewTickets] = useState(0)
  const [residentTotal, setResidentTotal] = useState(0)
  const today = todayIsoDate()

  useEffect(() => {
    void Promise.all([fetchPasses(settlementId), fetchTickets(settlementId), fetchWhitelist(settlementId)])
      .then(([passRows, ticketRows, whitelistRows]) => {
        const guest = passRows.filter((pass) => pass.resident_phone !== 'manual-override')
        setCarsToday(guest.filter((pass) => isPassCoversDate(pass, today)).length)
        setNewTickets(ticketRows.filter((ticket) => ticket.status === 'new').length)
        setResidentTotal(whitelistRows.length)
      })
      .catch(() => {
        setCarsToday(0)
        setNewTickets(0)
        setResidentTotal(0)
      })
  }, [settlementId, checklistRefresh, today])

  const kpis = [
    { label: 'Машины на сегодня', value: carsToday, action: () => onNavigate('passes', { passSubTab: 'today' }) },
    { label: 'Новые обращения', value: newTickets, action: () => onNavigate('tickets', { ticketFilter: 'new' }) },
    { label: 'Жители в списке', value: residentTotal, action: () => onNavigate('residents') },
  ] as const

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-pine-900">Главная</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setModal('news')}
            className="rounded-xl bg-pine-700 px-3 py-2 text-sm font-medium text-white"
          >
            + Новость
          </button>
          <button
            type="button"
            onClick={() => setModal('resident')}
            className="rounded-xl border border-pine-200 bg-white px-3 py-2 text-sm font-medium text-pine-800"
          >
            + Житель
          </button>
        </div>
      </div>

      <UkGettingStartedChecklist
        settlementId={settlementId}
        refreshKey={checklistRefresh}
        onOpenResidents={() => setModal('resident')}
        onOpenNews={() => setModal('news')}
        onOpenInvite={() => setModal('invite')}
        onReset={onChecklistBump}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.action}
            className="rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-pine-300"
          >
            <p className="text-2xl font-semibold text-pine-900">{kpi.value}</p>
            <p className="mt-1 text-sm text-stone-600">{kpi.label}</p>
          </button>
        ))}
      </div>

      {modal === 'resident' && (
        <Modal title="Добавить жителя" onClose={() => setModal(null)}>
          <UkAddResidentForm
            settlementId={settlementId}
            onSuccess={() => {
              setModal(null)
              onChecklistBump()
            }}
            onNotice={onNotice}
          />
        </Modal>
      )}
      {modal === 'news' && (
        <Modal title="Новая новость" onClose={() => setModal(null)}>
          <UkPublishNewsForm
            settlementId={settlementId}
            onSuccess={() => {
              setModal(null)
              onChecklistBump()
            }}
            onNotice={onNotice}
          />
        </Modal>
      )}
      {modal === 'invite' && (
        <Modal title="Приглашение жителям" onClose={() => setModal(null)}>
          <ResidentInviteCard
            settlementId={settlementId}
            settlementName={settlementName}
            onCopied={() => {
              markInviteCopied(settlementId)
              onNotice('Приглашение скопировано')
              onChecklistBump()
            }}
          />
        </Modal>
      )}
    </section>
  )
}

function PassesPanel({
  settlementId,
  subTab,
  onSubTabChange,
}: {
  settlementId: string
  subTab: 'today' | 'all' | 'permanent'
  onSubTabChange: (tab: 'today' | 'all' | 'permanent') => void
}) {
  const [query, setQuery] = useState('')
  const [passes, setPasses] = useState<GuestPass[]>([])
  const [vehicles, setVehicles] = useState<PermanentVehicle[]>([])
  const [nameMap, setNameMap] = useState<Map<string, string>>(() => new Map())
  const [error, setError] = useState('')
  const today = todayIsoDate()

  async function load() {
    setError('')
    try {
      const [passRows, vehicleRows, whitelistRows] = await Promise.all([
        fetchPasses(settlementId),
        fetchVehicles(settlementId),
        fetchWhitelist(settlementId),
      ])
      setPasses(passRows.filter((pass) => pass.resident_phone !== 'manual-override'))
      setVehicles(vehicleRows)
      setNameMap(buildWhitelistNameMap(whitelistRows))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить пропуска')
    }
  }

  useEffect(() => {
    void load()
  }, [settlementId])

  const todayPasses = useMemo(
    () => passes.filter((pass) => isPassCoversDate(pass, today)),
    [passes, today],
  )

  const allPassesSorted = useMemo(
    () =>
      [...passes].sort((a, b) => {
        const aKey = a.created_at || a.visit_date
        const bKey = b.created_at || b.visit_date
        return bKey.localeCompare(aKey)
      }),
    [passes],
  )

  const filteredPasses = (subTab === 'today' ? todayPasses : allPassesSorted).filter((pass) =>
    passMatchesUkSearch(pass, query, nameMap),
  )

  const filteredVehicles = vehicles.filter((vehicle) => vehicleMatchesUkSearch(vehicle, query))

  const searchPlaceholder =
    subTab === 'permanent' ? 'Госномер или участок' : 'Госномер или ФИО владельца'

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold text-pine-900">Пропуска</h1>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['today', 'Машины на сегодня'],
            ['all', 'Все пропуска'],
            ['permanent', 'Постоянные авто'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              onSubTabChange(id)
              setQuery('')
            }}
            className={`rounded-xl px-3 py-2 text-sm ${subTab === id ? 'bg-pine-700 text-white' : 'bg-pine-50'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <PassesSearchField query={query} onQueryChange={setQuery} placeholder={searchPlaceholder} />

      {subTab !== 'permanent' && (
        <div className="space-y-3">
          {filteredPasses.length === 0 && <p className="text-stone-500">Пропусков не найдено.</p>}
          {filteredPasses.map((pass) => (
            <article key={pass.id} className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-lg font-semibold text-pine-900">
                {pass.is_taxi_or_courier ? 'Такси/Курьер' : pass.plate_number || 'Без номера'}
              </p>
              <p className="text-sm text-stone-600">
                {residentDisplayName(nameMap, pass.unit, pass.resident_phone)} · Участок {formatUnitLabel(pass.unit)}
              </p>
              <p className="text-sm text-stone-600">{formatPassSchedule(pass)}</p>
              {pass.comment && <p className="mt-1 text-sm text-stone-600">{pass.comment}</p>}
            </article>
          ))}
        </div>
      )}

      {subTab === 'permanent' && (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-pine-50 text-pine-900">
              <tr>
                <th className="px-4 py-3">Госномер</th>
                <th className="px-4 py-3">Участок</th>
                <th className="px-4 py-3">Комментарий</th>
              </tr>
            </thead>
            <tbody>
              {filteredVehicles.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-4 text-stone-500">
                    Постоянных авто не найдено.
                  </td>
                </tr>
              )}
              {filteredVehicles.map((vehicle) => (
                <tr key={vehicle.id} className="border-t border-stone-100">
                  <td className="px-4 py-3 font-medium">{vehicle.plate_number}</td>
                  <td className="px-4 py-3">{formatUnitLabel(vehicle.unit)}</td>
                  <td className="px-4 py-3">{vehicle.model_comment || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function PassesSearchField({
  query,
  onQueryChange,
  placeholder,
}: {
  query: string
  onQueryChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="block text-sm font-medium text-stone-700">
      Поиск
      <div className="relative mt-1">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
        <input
          className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          maxLength={100}
          placeholder={placeholder}
        />
      </div>
    </label>
  )
}

function ResidentsPanel({
  settlementId,
  settlementName,
  onNotice,
}: {
  settlementId: string
  settlementName: string
  onNotice: (message: string) => void
}) {
  const [rows, setRows] = useState<WhitelistResident[]>([])
  const [search, setSearch] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [error, setError] = useState('')
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    const qDigits = q.replace(/\D/g, '')
    return rows.filter((row) => {
      const unitHit = row.unit.toLowerCase().includes(q)
      const nameHit = (row.full_name || '').toLowerCase().includes(q)
      const phoneHit = qDigits.length > 0 && row.phone.includes(qDigits)
      return unitHit || nameHit || phoneHit
    })
  }, [rows, search])

  async function load() {
    setRows(await fetchWhitelist(settlementId))
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [settlementId])

  const needsOnboarding = showResidentsOnboarding(rows)

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold text-pine-900">Жители</h1>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {needsOnboarding && <ResidentsOnboardingHint onImport={() => setImportOpen(true)} />}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 flex-1">
            <UkAddResidentForm
              settlementId={settlementId}
              layout="compact"
              onNotice={onNotice}
              onSuccess={() => void load()}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium"
            >
              Массовый импорт из Excel / CSV
            </button>
            <ResidentInviteCopyButton
              settlementId={settlementId}
              settlementName={settlementName}
              onCopied={() => onNotice('Приглашение скопировано')}
            />
          </div>
        </div>
      </div>
      <label className="block text-sm font-medium text-stone-700">
        Поиск по участку, телефону или ФИО
        <div className="relative mt-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
          <input
            className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={100}
            placeholder="Например: 42 или Иванов"
          />
        </div>
      </label>
      <div className="overflow-x-auto rounded-3xl bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-pine-50">
            <tr>
              <th className="px-4 py-3">Участок</th>
              <th className="px-4 py-3">Телефон</th>
              <th className="px-4 py-3">ФИО</th>
              <th className="px-4 py-3">Статус</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => (
              <tr key={row.id} className="border-t border-stone-100">
                <td className="px-4 py-3">{formatUnitLabel(row.unit)}</td>
                <td className="px-4 py-3">{formatPhoneDisplay(row.phone)}</td>
                <td className="px-4 py-3">{row.full_name || '—'}</td>
                <td className="px-4 py-3">
                  <StatusBadge tone={row.is_activated ? 'green' : 'amber'}>
                    {row.is_activated ? 'Активирован' : 'Не заходил'}
                  </StatusBadge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className="text-sm text-pine-700 underline"
                      onClick={() =>
                        void resetResidentPassword(row.id)
                          .then(load)
                          .then(() =>
                            onNotice(
                              'Пароль сброшен. Житель задаст новый пароль во вкладке «Регистрация».',
                            ),
                          )
                          .catch((err) => setError(err instanceof Error ? err.message : 'Ошибка сброса'))
                      }
                    >
                      Сбросить пароль
                    </button>
                    {deleteConfirmId === row.id ? (
                      <InlineDeleteConfirm
                        active
                        onConfirm={() =>
                          void deleteWhitelistResident(settlementId, row.id)
                            .then(load)
                            .then(() => {
                              setDeleteConfirmId(null)
                              onNotice('Житель удалён')
                            })
                            .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось удалить'))
                        }
                        onCancel={() => setDeleteConfirmId(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="text-sm text-red-700 underline"
                        onClick={() => setDeleteConfirmId(row.id)}
                      >
                        Удалить
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {importOpen && (
        <ImportModal
          settlementId={settlementId}
          onClose={() => setImportOpen(false)}
          onDone={async () => {
            setImportOpen(false)
            onNotice('Жители добавлены')
            await load()
          }}
        />
      )}
    </section>
  )
}

function ResidentsOnboardingHint({ onImport }: { onImport: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-4">
      <h3 className="text-base font-semibold text-pine-900">Быстрый старт реестра жителей</h3>
      <p className="mt-2 text-sm text-stone-600">
        Загрузите список из Excel или CSV — жители активируются по номеру телефона из реестра, без SMS-подтверждения.
        Формат строки: участок; телефон; ФИО.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onImport}
          className="rounded-xl bg-pine-700 px-4 py-2 text-sm font-medium text-white"
        >
          Массовый импорт
        </button>
        <button
          type="button"
          onClick={downloadWhitelistSampleCsv}
          className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium"
        >
          Скачать пример таблицы
        </button>
      </div>
    </div>
  )
}

function ImportModal({
  settlementId,
  onClose,
  onDone,
}: {
  settlementId: string
  onClose: () => void
  onDone: () => Promise<void>
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [report, setReport] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onImport() {
    const parsed = parseWhitelistPaste(text)
    if (parsed.rows.length === 0) {
      setError(parsed.errors[0]?.message || 'Нет корректных строк для загрузки')
      if (parsed.errors.length > 0) {
        setReport(parsed.errors.map((row) => `Строка ${row.line}: ${row.message}`).join('\n'))
      }
      return
    }
    setBusy(true)
    setError('')
    try {
      await importWhitelist(settlementId, parsed.rows)
      const lines = [
        `Успешно загружено: ${parsed.rows.length} из ${parsed.total} строк.`,
        parsed.errors.length > 0 ? 'Строки с ошибками:' : '',
        ...parsed.errors.map((row) => `Строка ${row.line}: ${row.message}`),
      ].filter(Boolean)
      const message = lines.join('\n')
      setReport(message)
      await onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка импорта')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Массовый импорт" onClose={onClose}>
      <p className="mb-3 text-sm text-stone-600">Вставьте строки в формате Участок; Телефон; ФИО или таблицу из Excel.</p>
      <textarea
        className="min-h-40 w-full rounded-xl border border-stone-300 p-3"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={50000}
        placeholder="Например: 42; +79991234567; Иванов Иван Иванович"
      />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {report && (
        <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
          {report}
        </pre>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void onImport()}
        className="mt-3 w-full rounded-xl bg-pine-700 px-4 py-3 text-white disabled:opacity-60"
      >
        {busy ? 'Отправка...' : 'Загрузить'}
      </button>
    </Modal>
  )
}

function NewsPanel({
  settlementId,
  focusForm,
  onFocusConsumed,
  onNotice,
}: {
  settlementId: string
  focusForm?: boolean
  onFocusConsumed?: () => void
  onNotice: (message: string) => void
}) {
  const formRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<NewsItem[]>([])
  const [editing, setEditing] = useState<NewsItem | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function load() {
    setItems(await fetchNews(settlementId))
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [settlementId])

  useEffect(() => {
    if (!focusForm) return
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    onFocusConsumed?.()
  }, [focusForm, onFocusConsumed])

  async function confirmDelete(itemId: string) {
    try {
      await deleteNews(itemId)
      setConfirmDeleteId(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить')
    }
  }

  return (
    <section className="space-y-4">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {items.length === 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <h3 className="text-base font-semibold text-pine-900">Пока новостей нет</h3>
          <p className="mt-2 text-sm text-stone-600">
            Новости — односторонние объявления УК: жители читают без переписки и флуда в общих чатах.
          </p>
          <button
            type="button"
            className="mt-3 rounded-xl bg-pine-700 px-4 py-2 text-sm font-medium text-white"
            onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}
          >
            Создать первую новость
          </button>
        </div>
      )}
      <div ref={formRef} className="rounded-3xl bg-white p-4 shadow-sm">
        <UkPublishNewsForm settlementId={settlementId} onNotice={onNotice} onSuccess={() => void load()} />
      </div>
      <div className="space-y-3">
        {items.map((item) => {
          const parsed = parseNewsBody(item.content)
          return (
            <article key={item.id} className={`rounded-2xl p-4 shadow-sm ${item.is_pinned ? 'bg-pine-50' : 'bg-white'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <NewsBadgeTag kind={parsed.kind} />
                  {item.is_pinned && <StatusBadge tone="green">Закреплено</StatusBadge>}
                </div>
                <h3 className="w-full font-semibold text-pine-900">{item.title}</h3>
              </div>
              <p className="mt-1 text-sm text-stone-500">{formatNewsDateTime(item.created_at)}</p>
              <p className="mt-2 whitespace-pre-wrap text-stone-700">{parsed.text}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <button type="button" className="text-pine-700 underline" onClick={() => setEditing(item)}>
                  Редактировать
                </button>
                <button
                  type="button"
                  className="text-pine-700 underline"
                  onClick={() => void setNewsPinned(item.id, !item.is_pinned).then(load)}
                >
                  {item.is_pinned ? 'Открепить' : 'Закрепить'}
                </button>
                {confirmDeleteId === item.id ? (
                  <InlineDeleteConfirm
                    active
                    onConfirm={() => void confirmDelete(item.id)}
                    onCancel={() => setConfirmDeleteId(null)}
                  />
                ) : (
                  <button type="button" className="text-red-700 underline" onClick={() => setConfirmDeleteId(item.id)}>
                    Удалить
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {editing && (
        <EditNewsModal
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      )}
    </section>
  )
}

function EditNewsModal({
  item,
  onClose,
  onSaved,
}: {
  item: NewsItem
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const initial = parseNewsBody(item.content)
  const [title, setTitle] = useState(item.title)
  const [content, setContent] = useState(initial.text)
  const [badgeKind, setBadgeKind] = useState<NewsBadgeKind>(initial.kind ?? 'announcement')
  const [pinned, setPinned] = useState(item.is_pinned)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const titleLen = sanitizePlainText(title).length
  const contentLen = sanitizePlainText(content).length
  const canSave = titleLen >= 5 && contentLen >= 10 && !busy

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    const cleanTitle = sanitizePlainText(title)
    const cleanContent = sanitizePlainText(content)
    setBusy(true)
    try {
      await updateNews(item.id, cleanTitle, encodeNewsBody(badgeKind, cleanContent), pinned)
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Редактировать новость" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-stone-700">Тип новости</legend>
          <div className="flex flex-wrap gap-2">
            {NEWS_BADGE_OPTIONS.map((option) => (
              <label
                key={option.id}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-sm ${
                  badgeKind === option.id ? 'border-pine-600 bg-pine-50' : 'border-stone-200'
                }`}
              >
                <input
                  type="radio"
                  name="edit-news-badge"
                  className="sr-only"
                  checked={badgeKind === option.id}
                  onChange={() => setBadgeKind(option.id)}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm font-medium">
          <span className="flex items-baseline justify-between gap-2">
            Заголовок *
            <span className="text-xs font-normal text-stone-500">{title.length} / 100</span>
          </span>
          <input
            className={inputClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            minLength={5}
            maxLength={100}
            placeholder="Например: Отключение воды 28 декабря"
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="flex items-baseline justify-between gap-2">
            Описание *
            <span className="text-xs font-normal text-stone-500">{content.length} / 600</span>
          </span>
          <textarea
            className={`${inputClass} min-h-28`}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            required
            minLength={10}
            maxLength={600}
            placeholder="Например: Уважаемые жители! С 10:00 до 14:00..."
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} />
          Закрепить наверху
        </label>
        {!canSave && !busy && (
          <p className="text-xs text-stone-500">Минимум 5 символов в заголовке и 10 в описании</p>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={!canSave} className="w-full rounded-xl bg-pine-700 px-4 py-3 text-white disabled:opacity-60">
          {busy ? 'Сохранение...' : 'Сохранить'}
        </button>
      </form>
    </Modal>
  )
}

function TicketsPanel({
  settlementId,
  initialFilter,
  onFilterConsumed,
}: {
  settlementId: string
  initialFilter?: 'all' | TicketStatus | null
  onFilterConsumed?: () => void
}) {
  const [items, setItems] = useState<Ticket[]>([])
  const [residentNames, setResidentNames] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'all' | TicketStatus>('new')
  const [heldIds, setHeldIds] = useState<Set<string>>(() => new Set())
  const [statusHints, setStatusHints] = useState<Record<string, string>>({})
  const [closing, setClosing] = useState<Ticket | null>(null)
  const [error, setError] = useState('')

  async function load() {
    const [ticketRows, whitelistRows] = await Promise.all([fetchTickets(settlementId), fetchWhitelist(settlementId)])
    setItems(ticketRows)
    const names: Record<string, string> = {}
    whitelistRows.forEach((row) => {
      if (row.full_name) names[row.phone] = row.full_name
    })
    setResidentNames(names)
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
  }, [settlementId])

  useEffect(() => {
    if (!initialFilter) return
    setFilter(initialFilter)
    setHeldIds(new Set())
    setStatusHints({})
    onFilterConsumed?.()
  }, [initialFilter, onFilterConsumed])

  function selectFilter(next: 'all' | TicketStatus) {
    setFilter(next)
    setHeldIds(new Set())
    setStatusHints({})
  }

  function patchTicketLocal(id: string, patch: Partial<Ticket>) {
    const now = new Date().toISOString()
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch, updated_at: now } : row)))
  }

  async function takeInWork(ticket: Ticket) {
    try {
      await updateTicket(ticket.id, { status: 'in_progress' })
      patchTicketLocal(ticket.id, { status: 'in_progress' })
      setHeldIds((prev) => new Set(prev).add(ticket.id))
      setStatusHints((prev) => ({ ...prev, [ticket.id]: '✓ Статус изменён на «В работе»' }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить статус')
    }
  }

  const counts = useMemo(
    () => ({
      new: items.filter((item) => item.status === 'new').length,
      in_progress: items.filter((item) => item.status === 'in_progress').length,
      done: items.filter((item) => item.status === 'done').length,
      all: items.length,
    }),
    [items],
  )

  const visible = useMemo(() => {
    const filtered =
      filter === 'all'
        ? items
        : items.filter((item) => item.status === filter || heldIds.has(item.id))
    if (filter === 'new') {
      return [...filtered].sort((a, b) => a.created_at.localeCompare(b.created_at))
    }
    const sortKey = (ticket: Ticket) => ticket.updated_at || ticket.created_at
    return [...filtered].sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
  }, [items, filter, heldIds])

  return (
    <section className="space-y-4">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['new', 'Новые'],
            ['in_progress', 'В работе'],
            ['done', 'Выполнены'],
            ['all', 'Все'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => selectFilter(id)}
            className={`rounded-xl px-3 py-2 text-sm ${filter === id ? 'bg-pine-700 text-white' : 'bg-white'}`}
          >
            {label} ({counts[id]})
          </button>
        ))}
      </div>
      {filter !== 'new' && <p className="text-xs text-stone-500">Сначала недавние обновления</p>}
      {visible.map((ticket) => {
        const badge = ticketStatusLabel(ticket.status)
        const residentName = residentNames[ticket.resident_phone]
        return (
          <article key={ticket.id} className="relative rounded-2xl bg-white p-4 shadow-sm">
            <div className="absolute right-4 top-4 flex items-center gap-1.5">
              {ticket.status === 'in_progress' && (
                <User className="h-4 w-4 text-amber-700" aria-label="В работе у диспетчера" />
              )}
              <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
            </div>
            <div className="pr-32">
              <p className="text-sm text-stone-500">{formatNewsDateTime(ticket.created_at)}</p>
              <p className="mt-1 font-semibold text-pine-900">
                {residentName || 'Житель'}
                {ticket.unit ? ` · участок ${formatUnitLabel(ticket.unit)}` : ''}
              </p>
              <p className="mt-2 text-stone-700">{ticket.description}</p>
            </div>
            {statusHints[ticket.id] && (
              <p className="mt-2 text-sm font-medium text-emerald-700">{statusHints[ticket.id]}</p>
            )}
            {ticket.photo_base64_or_url && (
              <img src={ticket.photo_base64_or_url} alt="Фото жителя" className="mt-3 max-h-48 rounded-xl object-cover" />
            )}
            {ticket.uk_comment && <p className="mt-2 text-sm text-stone-600">Комментарий УК: {ticket.uk_comment}</p>}
            {ticket.uk_photo_base64_or_url && (
              <img src={ticket.uk_photo_base64_or_url} alt="Фотоотчёт УК" className="mt-3 max-h-48 rounded-xl object-cover" />
            )}
            {ticket.rating != null && (
              <p className="mt-2 text-sm text-stone-700">
                Оценка жителя: ★ {ticket.rating}/5
                {ticket.rating_comment ? ` — ${ticket.rating_comment}` : ''}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {ticket.status === 'new' && (
                <button
                  type="button"
                  className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-semibold text-amber-950"
                  onClick={() => void takeInWork(ticket)}
                >
                  Взять в работу
                </button>
              )}
              {ticket.status !== 'done' && (
                <button
                  type="button"
                  className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  onClick={() => setClosing(ticket)}
                >
                  Выполнена
                </button>
              )}
            </div>
          </article>
        )
      })}
      {closing && (
        <CloseTicketModal
          ticket={closing}
          onClose={() => setClosing(null)}
          onSaved={async (saved) => {
            setClosing(null)
            patchTicketLocal(saved.id, saved)
            setHeldIds((prev) => new Set(prev).add(saved.id))
            setStatusHints((prev) => ({ ...prev, [saved.id]: '✓ Статус изменён на «Выполнена»' }))
          }}
        />
      )}
    </section>
  )
}

function CloseTicketModal({
  ticket,
  onClose,
  onSaved,
}: {
  ticket: Ticket
  onClose: () => void
  onSaved: (saved: Ticket) => Promise<void>
}) {
  const [comment, setComment] = useState(ticket.uk_comment ?? '')
  const [photo, setPhoto] = useState<string | null>(ticket.uk_photo_base64_or_url)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSave() {
    setBusy(true)
    try {
      const ukComment = sanitizePlainText(comment) || null
      await updateTicket(ticket.id, {
        status: 'done',
        uk_comment: ukComment,
        uk_photo_base64_or_url: photo,
      })
      const now = new Date().toISOString()
      await onSaved({
        ...ticket,
        status: 'done',
        uk_comment: ukComment,
        uk_photo_base64_or_url: photo,
        updated_at: now,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось закрыть заявку')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Закрыть обращение" onClose={onClose}>
      <div className="space-y-3">
        <label className="block text-sm font-medium">
          Комментарий УК
          <textarea
            className={`${inputClass} min-h-24`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={1000}
            placeholder="Например: Мастер выехал, починим до 15:00"
          />
        </label>
        <PhotoField label="Фотоотчёт (необязательно)" value={photo} onChange={setPhoto} />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          type="button"
          disabled={busy}
          onClick={() => void onSave()}
          className="w-full rounded-xl bg-pine-700 px-4 py-3 text-white disabled:opacity-60"
        >
          {busy ? 'Сохранение...' : 'Отметить выполненной'}
        </button>
      </div>
    </Modal>
  )
}

export async function ukLogout() {
  clearUkSettlementId()
  await requireSupabase().auth.signOut()
}
