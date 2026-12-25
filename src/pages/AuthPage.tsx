import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Building2,
  ClipboardCopy,
  Home,
  KeyRound,
  Phone,
  ShieldCheck,
  Trees,
  X,
} from 'lucide-react'
import {
  activateResident,
  checkWhitelist,
  fetchSettlementByInvite,
  loginResident,
  loginUk,
  lookupResidentSettlements,
  recoverUk,
  registerUk,
  toUserError,
} from '../lib/authApi'
import type { SettlementPublic } from '../lib/types'
import { PhoneField } from '../components/PhoneField'
import {
  formatPhoneDisplay,
  isStrongEnoughPassword,
  isValidPhone,
  normalizePhone,
  sanitizeText,
} from '../utils/validation'

type RoleTab = 'resident' | 'uk'
type ResidentView = 'login' | 'activate' | 'missing' | 'invite-missing'
type UkView = 'login' | 'register' | 'recover'

const TEST_RESIDENT_PHONE = '+7 (999) 123-45-67'
const TEST_RESIDENT_PASSWORD = '123456'
const TEST_UK_EMAIL = 'uk@sosna.ru'
const TEST_UK_PASSWORD = '123456'
const TEST_INVITE = 'SOSNA-2026'
const TEST_NEW_RESIDENT_PHONE = '+7 (999) 765-43-21'

function readInviteFromUrl(): string {
  const params = new URLSearchParams(window.location.search)
  return (params.get('invite') ?? '').trim().toUpperCase()
}

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: ReactNode
}) {
  return (
    <label className="block text-sm font-medium text-stone-700" htmlFor={id}>
      {label}
      {children}
    </label>
  )
}

const inputClass =
  'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none ring-pine-600 focus:ring-2'

export function AuthPage() {
  const [tab, setTab] = useState<RoleTab>('resident')
  const [residentView, setResidentView] = useState<ResidentView>(
    readInviteFromUrl() ? 'invite-missing' : 'login',
  )
  const [ukView, setUkView] = useState<UkView>('login')
  const [inviteInput, setInviteInput] = useState(readInviteFromUrl())
  const [settlement, setSettlement] = useState<SettlementPublic | null>(null)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [passwordRepeat, setPasswordRepeat] = useState('')
  const [consent, setConsent] = useState(false)
  const [email, setEmail] = useState('')
  const [secretWord, setSecretWord] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotContacts, setForgotContacts] = useState<string[]>([])
  const [missingContacts, setMissingContacts] = useState('')
  const [whitelistName, setWhitelistName] = useState('')
  const [legalOpen, setLegalOpen] = useState<'privacy' | 'terms' | null>(null)

  const inviteFromUrl = useMemo(() => readInviteFromUrl(), [])

  useEffect(() => {
    if (!inviteFromUrl) return
    void resolveInvite(inviteFromUrl)
    // Invite is read once from the landing URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteFromUrl])

  async function resolveInvite(code: string) {
    setError('')
    setInfo('')
    setBusy(true)
    try {
      const found = await fetchSettlementByInvite(code)
      if (!found) {
        setSettlement(null)
        setResidentView('invite-missing')
        return
      }
      setSettlement(found)
      setResidentView('activate')
    } catch (err) {
      setSettlement(null)
      setResidentView('invite-missing')
      setError(toUserError(err, 'Ошибка проверки кода доступа'))
    } finally {
      setBusy(false)
    }
  }

  function fillResident() {
    setTab('resident')
    setResidentView('login')
    setPhone(TEST_RESIDENT_PHONE)
    setPassword(TEST_RESIDENT_PASSWORD)
    setError('')
    setInfo('Подставлены данные жителя уч. №42')
  }

  function fillUk() {
    setTab('uk')
    setUkView('login')
    setEmail(TEST_UK_EMAIL)
    setPassword(TEST_UK_PASSWORD)
    setError('')
    setInfo('Подставлены данные УК')
  }

  async function loginAsTestResident() {
    fillResident()
    setBusy(true)
    try {
      await loginResident(TEST_RESIDENT_PHONE, TEST_RESIDENT_PASSWORD)
    } catch (err) {
      setError(toUserError(err, 'Не удалось войти тестовым жителем'))
    } finally {
      setBusy(false)
    }
  }

  async function loginAsTestUk() {
    fillUk()
    setBusy(true)
    try {
      await loginUk(TEST_UK_EMAIL, TEST_UK_PASSWORD)
    } catch (err) {
      setError(toUserError(err, 'Не удалось войти тестовой УК'))
    } finally {
      setBusy(false)
    }
  }

  function fillInvite() {
    setTab('resident')
    setInviteInput(TEST_INVITE)
    setPhone(TEST_NEW_RESIDENT_PHONE)
    void resolveInvite(TEST_INVITE)
  }

  async function onResidentLogin(event: FormEvent) {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!isValidPhone(phone) || !password) {
      setError('Введите телефон и пароль')
      return
    }
    setBusy(true)
    try {
      await loginResident(phone, password)
    } catch (err) {
      setError(toUserError(err, 'Не удалось войти'))
    } finally {
      setBusy(false)
    }
  }

  async function onCheckPhone(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!settlement) {
      setError('Сначала укажите код доступа')
      return
    }
    if (!isValidPhone(phone)) {
      setError('Укажите корректный телефон')
      return
    }
    setBusy(true)
    try {
      const result = await checkWhitelist(settlement.invite_code, phone)
      if (!result.found) {
        setMissingContacts(result.uk_contacts || settlement.uk_contacts)
        setResidentView('missing')
        return
      }
      if (result.is_activated) {
        setResidentView('login')
        setInfo('Этот телефон уже активирован. Войдите с паролем.')
        return
      }
      setWhitelistName(result.full_name || '')
      setInfo(`Телефон найден${result.unit ? `, участок №${result.unit}` : ''}. Задайте пароль.`)
    } catch (err) {
      setError(toUserError(err, 'Ошибка проверки'))
    } finally {
      setBusy(false)
    }
  }

  async function onActivate(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!settlement) return
    if (!isValidPhone(phone)) {
      setError('Укажите корректный телефон')
      return
    }
    if (!isStrongEnoughPassword(password) || password !== passwordRepeat) {
      setError('Пароль не короче 6 символов и должен совпадать в обоих полях')
      return
    }
    if (!consent) {
      setError('Нужно согласие на обработку персональных данных')
      return
    }
    setBusy(true)
    try {
      const check = await checkWhitelist(settlement.invite_code, phone)
      if (!check.found) {
        setMissingContacts(check.uk_contacts || settlement.uk_contacts)
        setResidentView('missing')
        return
      }
      await activateResident(settlement.invite_code, phone, password, consent)
    } catch (err) {
      setError(toUserError(err, 'Не удалось активировать'))
    } finally {
      setBusy(false)
    }
  }

  async function onUkLogin(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await loginUk(email, password)
    } catch (err) {
      setError(toUserError(err, 'Не удалось войти'))
    } finally {
      setBusy(false)
    }
  }

  async function onUkRegister(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!isStrongEnoughPassword(password) || password !== passwordRepeat) {
      setError('Пароль не короче 6 символов и должен совпадать в обоих полях')
      return
    }
    if (sanitizeText(secretWord).length < 3) {
      setError('Укажите кодовое слово')
      return
    }
    setBusy(true)
    try {
      await registerUk(email, password, secretWord)
    } catch (err) {
      setError(toUserError(err, 'Не удалось зарегистрироваться'))
    } finally {
      setBusy(false)
    }
  }

  async function onUkRecover(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!isStrongEnoughPassword(password) || password !== passwordRepeat) {
      setError('Новый пароль не короче 6 символов и должен совпадать')
      return
    }
    setBusy(true)
    try {
      await recoverUk(email, secretWord, password)
      setUkView('login')
      setInfo('Пароль обновлён. Войдите с новым паролем.')
      setPassword('')
      setPasswordRepeat('')
    } catch (err) {
      setError(toUserError(err, 'Не удалось восстановить пароль'))
    } finally {
      setBusy(false)
    }
  }

  async function openForgot() {
    setForgotOpen(true)
    setForgotContacts([])
    const contacts = new Set<string>()
    if (settlement?.uk_contacts) contacts.add(settlement.uk_contacts)
    const normalized = normalizePhone(phone)
    if (normalized) {
      try {
        const rows = await lookupResidentSettlements(normalized)
        rows.forEach((row) => contacts.add(row.uk_contacts))
      } catch {
        // Contacts from invite are enough if lookup fails.
      }
    }
    setForgotContacts([...contacts])
  }

  return (
    <div className="min-h-svh bg-[radial-gradient(circle_at_top,_#e3eee7,_#f7f4ee_55%)]">
      <div className="mx-auto grid min-h-svh max-w-6xl lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="hidden flex-col justify-between bg-pine-800 px-10 py-12 text-pine-50 lg:flex">
          <div>
            <h1 className="mt-10 max-w-md text-4xl font-semibold leading-tight">
              Место
            </h1>
            <p className="mt-4 max-w-md text-pine-100">
              Ваш дом. Одно место для всего
            </p>
          </div>
        </aside>

        <main className="flex items-start justify-center px-4 py-6 sm:px-8 lg:items-center">
          <div className="w-full max-w-md space-y-4">
            <header className="lg:hidden">
              <p className="flex items-center gap-2 text-sm font-semibold text-pine-800">
                <Trees className="h-5 w-5" aria-hidden />
                Кабинет КП
              </p>
              <h1 className="mt-2 text-2xl font-semibold text-pine-900">Вход в сервис</h1>
            </header>

            <div className="grid grid-cols-2 rounded-2xl bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setTab('resident')
                  setError('')
                  setInfo('')
                }}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                  tab === 'resident' ? 'bg-pine-700 text-white' : 'text-stone-600'
                }`}
              >
                <Home className="h-4 w-4 shrink-0" aria-hidden />
                <span className="sm:hidden">Житель</span>
                <span className="hidden sm:inline">Я Житель</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('uk')
                  setError('')
                  setInfo('')
                }}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                  tab === 'uk' ? 'bg-pine-700 text-white' : 'text-stone-600'
                }`}
              >
                <Building2 className="h-4 w-4 shrink-0" aria-hidden />
                <span className="sm:hidden">УК</span>
                <span className="hidden sm:inline">Я Представитель УК</span>
              </button>
            </div>

            <section className="rounded-3xl border border-pine-100 bg-white p-5 shadow-sm sm:p-6">
              {tab === 'resident' && residentView === 'login' && (
                <form name="resident-login" onSubmit={onResidentLogin} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Вход жителя</h2>
                  <PhoneField id="resident-phone" value={phone} onChange={setPhone} label="Телефон" />
                  <Field id="resident-password" label="Пароль">
                    <input
                      id="resident-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Отправка...' : 'Войти'}
                  </button>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <button type="button" className="min-h-11 text-pine-700 underline" onClick={() => void openForgot()}>
                      Забыли пароль?
                    </button>
                    <button
                      type="button"
                      className="min-h-11 text-pine-700 underline"
                      onClick={() => {
                        setResidentView(settlement ? 'activate' : 'invite-missing')
                        if (!settlement && inviteInput) void resolveInvite(inviteInput)
                      }}
                    >
                      Есть код доступа
                    </button>
                  </div>
                </form>
              )}

              {tab === 'resident' && residentView === 'activate' && settlement && (
                <div className="space-y-4">
                  <p className="rounded-xl bg-pine-50 px-3 py-2 text-sm font-medium text-pine-800">
                    Подключение к КП «{settlement.name}»
                  </p>
                  <form name="resident-check-phone" onSubmit={onCheckPhone} className="space-y-4">
                    <PhoneField
                      id="activate-phone"
                      value={phone}
                      onChange={setPhone}
                      label="Телефон из списка УК"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl border border-pine-700 px-4 py-3 font-medium text-pine-800 disabled:opacity-60"
                    >
                      {busy ? 'Отправка...' : 'Проверить телефон'}
                    </button>
                  </form>
                  <form name="resident-activate" onSubmit={onActivate} className="space-y-4">
                    {whitelistName && (
                      <p className="text-sm text-stone-600">Житель: {whitelistName}</p>
                    )}
                    <Field id="activate-password" label="Пароль">
                      <input
                        id="activate-password"
                        name="new-password"
                        type="password"
                        autoComplete="new-password"
                        required
                        maxLength={64}
                        placeholder="Минимум 6 символов"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field id="activate-password-repeat" label="Пароль ещё раз">
                      <input
                        id="activate-password-repeat"
                        name="new-password-repeat"
                        type="password"
                        autoComplete="new-password"
                        required
                        maxLength={64}
                        placeholder="Минимум 6 символов"
                        value={passwordRepeat}
                        onChange={(event) => setPasswordRepeat(event.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <label className="flex items-start gap-2 text-sm text-stone-700">
                      <input
                        type="checkbox"
                        name="pdn-consent"
                        checked={consent}
                        onChange={(event) => setConsent(event.target.checked)}
                        className="mt-1"
                        required
                      />
                      <span>
                        Даю согласие на обработку персональных данных (152-ФЗ), ознакомлен с{' '}
                        <button
                          type="button"
                          className="text-pine-700 underline"
                          onClick={() => setLegalOpen('privacy')}
                        >
                          политикой конфиденциальности
                        </button>{' '}
                        и{' '}
                        <button
                          type="button"
                          className="text-pine-700 underline"
                          onClick={() => setLegalOpen('terms')}
                        >
                          пользовательским соглашением
                        </button>
                        .
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                    >
                      {busy ? 'Отправка...' : 'Активировать аккаунт'}
                    </button>
                  </form>
                  <button
                    type="button"
                    className="min-h-11 text-sm text-pine-700 underline"
                    onClick={() => setResidentView('login')}
                  >
                    Уже есть пароль — войти
                  </button>
                </div>
              )}

              {tab === 'resident' && residentView === 'missing' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Вас нет в списке</h2>
                  <p className="text-stone-600">
                    Телефон {phone || '—'} не найден в белом списке
                    {settlement ? ` КП «${settlement.name}»` : ''}. Позвоните в УК, чтобы вас добавили.
                  </p>
                  {missingContacts && (
                    <a
                      href={`tel:${missingContacts.replace(/[^\d+]/g, '')}`}
                      className="flex items-center gap-2 rounded-xl bg-pine-50 px-3 py-3 font-medium text-pine-800"
                    >
                      <Phone className="h-4 w-4" aria-hidden />
                      {missingContacts}
                    </a>
                  )}
                  <button
                    type="button"
                    className="min-h-11 text-sm text-pine-700 underline"
                    onClick={() => setResidentView('activate')}
                  >
                    Проверить другой номер
                  </button>
                </div>
              )}

              {tab === 'resident' && (residentView === 'invite-missing' || (residentView === 'activate' && !settlement)) && (
                <form
                  name="resident-invite"
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void resolveInvite(inviteInput)
                  }}
                >
                  <h2 className="text-xl font-semibold text-pine-900">
                    {error
                      ? 'Не удалось открыть приглашение'
                      : residentView === 'invite-missing' && inviteInput
                        ? 'Территория не найдена'
                        : 'Код доступа'}
                  </h2>
                  <p className="text-sm text-stone-600">
                    Откройте ссылку вида <code>?invite=SOSNA-2026</code> или введите код вручную.
                  </p>
                  <Field id="invite-code" label="Код доступа">
                    <input
                      id="invite-code"
                      name="invite"
                      autoComplete="off"
                      maxLength={30}
                      placeholder="Например: SOSNA-2026"
                      value={inviteInput}
                      onChange={(event) => setInviteInput(event.target.value.toUpperCase())}
                      className={inputClass}
                      required
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Отправка...' : 'Продолжить'}
                  </button>
                  <button
                    type="button"
                    className="min-h-11 text-sm text-pine-700 underline"
                    onClick={() => setResidentView('login')}
                  >
                    Назад ко входу
                  </button>
                </form>
              )}

              {tab === 'uk' && ukView === 'login' && (
                <form name="uk-login" onSubmit={onUkLogin} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Вход УК</h2>
                  <Field id="uk-email" label="Email">
                    <input
                      id="uk-email"
                      name="username"
                      type="email"
                      autoComplete="username"
                      required
                      maxLength={100}
                      placeholder="Например: uk@sosna.ru"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-password" label="Пароль">
                    <input
                      id="uk-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Отправка...' : 'Войти'}
                  </button>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <button type="button" className="min-h-11 text-pine-700 underline" onClick={() => setUkView('register')}>
                      Регистрация
                    </button>
                    <button type="button" className="min-h-11 text-pine-700 underline" onClick={() => setUkView('recover')}>
                      Восстановить пароль
                    </button>
                  </div>
                </form>
              )}

              {tab === 'uk' && ukView === 'register' && (
                <form name="uk-register" onSubmit={onUkRegister} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Регистрация УК</h2>
                  <Field id="uk-reg-email" label="Email">
                    <input
                      id="uk-reg-email"
                      name="username"
                      type="email"
                      autoComplete="username"
                      required
                      maxLength={100}
                      placeholder="Например: uk@sosna.ru"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-reg-password" label="Пароль">
                    <input
                      id="uk-reg-password"
                      name="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-reg-password-repeat" label="Пароль ещё раз">
                    <input
                      id="uk-reg-password-repeat"
                      name="new-password-repeat"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={passwordRepeat}
                      onChange={(event) => setPasswordRepeat(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-secret" label="Кодовое слово">
                    <input
                      id="uk-secret"
                      name="secret-word"
                      type="text"
                      autoComplete="off"
                      required
                      maxLength={50}
                      placeholder="Например: СОСНА2026"
                      value={secretWord}
                      onChange={(event) => setSecretWord(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Отправка...' : 'Создать аккаунт'}
                  </button>
                  <button type="button" className="min-h-11 text-sm text-pine-700 underline" onClick={() => setUkView('login')}>
                    Уже есть аккаунт
                  </button>
                </form>
              )}

              {tab === 'uk' && ukView === 'recover' && (
                <form name="uk-recover" onSubmit={onUkRecover} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Восстановление пароля УК</h2>
                  <Field id="uk-rec-email" label="Email">
                    <input
                      id="uk-rec-email"
                      name="username"
                      type="email"
                      autoComplete="username"
                      required
                      maxLength={100}
                      placeholder="Например: uk@sosna.ru"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-rec-secret" label="Кодовое слово">
                    <input
                      id="uk-rec-secret"
                      name="secret-word"
                      type="text"
                      autoComplete="off"
                      required
                      maxLength={50}
                      placeholder="Например: СОСНА2026"
                      value={secretWord}
                      onChange={(event) => setSecretWord(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-rec-password" label="Новый пароль">
                    <input
                      id="uk-rec-password"
                      name="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field id="uk-rec-password-repeat" label="Новый пароль ещё раз">
                    <input
                      id="uk-rec-password-repeat"
                      name="new-password-repeat"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={64}
                      placeholder="Минимум 6 символов"
                      value={passwordRepeat}
                      onChange={(event) => setPasswordRepeat(event.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Сохранение...' : 'Сохранить новый пароль'}
                  </button>
                  <button type="button" className="min-h-11 text-sm text-pine-700 underline" onClick={() => setUkView('login')}>
                    Назад ко входу
                  </button>
                </form>
              )}

              {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="mt-4 rounded-xl bg-pine-50 px-3 py-2 text-sm text-pine-800">{info}</p>}
              {inviteFromUrl && tab === 'resident' && settlement && residentView === 'login' && (
                <p className="mt-3 text-xs text-stone-500">Код доступа из ссылки: {inviteFromUrl}</p>
              )}
            </section>

            <section className="rounded-3xl border border-dashed border-pine-300 bg-white/80 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-pine-900">
                <ShieldCheck className="h-4 w-4" aria-hidden />
                Тестовые данные для проверки (КП «Сосновый берег»)
              </h2>
              <ul className="mt-3 space-y-1 text-sm text-stone-600">
                <li>УК: {TEST_UK_EMAIL} / {TEST_UK_PASSWORD}</li>
                <li>Житель уч. №42: {TEST_RESIDENT_PHONE} / {TEST_RESIDENT_PASSWORD}</li>
                <li>Код доступа: {TEST_INVITE}, новый житель {formatPhoneDisplay('+79997654321')}</li>
                <li>Кодовое слово УК для восстановления: СОСНА</li>
              </ul>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={fillResident}
                  className="rounded-xl bg-pine-100 px-3 py-2 text-sm font-medium text-pine-800"
                >
                  Подставить жителя
                </button>
                <button
                  type="button"
                  onClick={fillUk}
                  className="rounded-xl bg-pine-100 px-3 py-2 text-sm font-medium text-pine-800"
                >
                  Подставить УК
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loginAsTestResident()}
                  className="rounded-xl bg-pine-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  Войти как житель
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loginAsTestUk()}
                  className="rounded-xl bg-pine-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  Войти как УК
                </button>
                <button
                  type="button"
                  onClick={fillInvite}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-pine-100 px-3 py-2 text-sm font-medium text-pine-800 sm:col-span-2"
                >
                  <ClipboardCopy className="h-4 w-4" aria-hidden />
                  Открыть ссылку с кодом доступа
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>

      {legalOpen && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold text-pine-900">
                {legalOpen === 'privacy' ? 'Политика конфиденциальности' : 'Пользовательское соглашение'}
              </h2>
              <button type="button" onClick={() => setLegalOpen(null)} aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-stone-600">
              {legalOpen === 'privacy'
                ? 'УК на территории — оператор персональных данных. Наш сервис обрабатывает телефон, ФИО, участок и госномер только для доступа, пропусков и заявок. Данные одной территории не передаются жителям другой.'
                : 'Житель получает доступ после сверки телефона с белым списком УК. Запрещено передавать пароль третьим лицам. УК отвечает за актуальность whitelist и контакты для сброса доступа.'}
            </p>
          </div>
        </div>
      )}

      {forgotOpen && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-title"
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="forgot-title" className="flex items-center gap-2 text-lg font-semibold text-pine-900">
                <KeyRound className="h-5 w-5" aria-hidden />
                Сброс пароля жителя
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Закрыть"
                className="inline-flex h-11 w-11 items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-stone-600">
              Пароль жителя сбрасывает УК. Позвоните диспетчеру — после сброса задайте новый пароль по ссылке с
              кодом доступа.
            </p>
            {forgotContacts.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {forgotContacts.map((contact) => (
                  <li key={contact}>
                    <a
                      className="flex items-center gap-2 rounded-xl bg-pine-50 px-3 py-2 font-medium text-pine-800"
                      href={`tel:${contact.replace(/[^\d+]/g, '')}`}
                    >
                      <Phone className="h-4 w-4" aria-hidden />
                      {contact}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-stone-600">
                Контакты УК указаны в приглашении на территорию. Для тестового КП: +7 (495) 000-11-22.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
