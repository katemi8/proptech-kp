import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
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
  activateResidentForSettlement,
  checkWhitelistForSettlement,
  fetchSettlementById,
  loginResident,
  loginUk,
  lookupResidentSettlements,
  recoverUk,
  registerUk,
  toUserError,
} from '../lib/authApi'
import { readCommunityIdFromUrl, TEST_SOSNA_SETTLEMENT_ID } from '../utils/ukOnboarding'
import type { SettlementPublic } from '../lib/types'
import { PhoneField } from '../components/PhoneField'
import { PdConsentCheckboxes } from '../components/PdConsentCheckboxes'
import { LegalDocModal } from '../components/LegalDocModal'
import {
  NOT_IN_RESIDENT_LIST_MESSAGE,
  PDN_CONSENT_TEXT,
  PRIVACY_POLICY_TEXT,
  USER_AGREEMENT_TEXT,
} from '../utils/legalTexts'
import {
  formatPhoneDisplay,
  isStrongEnoughPassword,
  isValidPhone,
  normalizePhone,
  sanitizeText,
} from '../utils/validation'

type RoleTab = 'resident' | 'uk'
type ResidentSubTab = 'login' | 'register'
type UkView = 'login' | 'register' | 'recover'

const TEST_RESIDENT_PHONE = '+7 (999) 123-45-67'
const TEST_RESIDENT_PASSWORD = '123456'
const TEST_UK_EMAIL = 'uk@sosna.ru'
const TEST_UK_PASSWORD = '123456'
const TEST_NEW_RESIDENT_PHONE = '+7 (999) 765-43-21'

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
  const [residentSubTab, setResidentSubTab] = useState<ResidentSubTab>('login')
  const [ukView, setUkView] = useState<UkView>('login')
  const [settlement, setSettlement] = useState<SettlementPublic | null>(null)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [passwordRepeat, setPasswordRepeat] = useState('')
  const [consentPdn, setConsentPdn] = useState(false)
  const [acceptPolicy, setAcceptPolicy] = useState(false)
  const [ukConsentPdn, setUkConsentPdn] = useState(false)
  const [ukAcceptPolicy, setUkAcceptPolicy] = useState(false)
  const [email, setEmail] = useState('')
  const [secretWord, setSecretWord] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotContacts, setForgotContacts] = useState<string[]>([])
  const [legalOpen, setLegalOpen] = useState<'pdn-consent' | 'privacy-terms' | null>(null)

  const residentRegisterReady =
    consentPdn &&
    acceptPolicy &&
    isValidPhone(phone) &&
    isStrongEnoughPassword(password) &&
    password === passwordRepeat

  const ukRegisterReady =
    ukConsentPdn &&
    ukAcceptPolicy &&
    sanitizeText(email).length > 0 &&
    isStrongEnoughPassword(password) &&
    password === passwordRepeat &&
    sanitizeText(secretWord).length >= 3

  useEffect(() => {
    const communityId = readCommunityIdFromUrl()
    if (communityId) void openCommunityLink(communityId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function openCommunityLink(communityId: string) {
    setError('')
    setInfo('')
    setBusy(true)
    try {
      const found = await fetchSettlementById(communityId)
      if (!found) {
        setError('Ссылка на сообщество недействительна')
        setResidentSubTab('login')
        return
      }
      setSettlement(found)
      setTab('resident')
      setResidentSubTab('register')
      setInfo(`Регистрация в сообществе «${found.name}»`)
    } catch (err) {
      setError(toUserError(err, 'Не удалось открыть ссылку'))
    } finally {
      setBusy(false)
    }
  }

  async function resolveSettlementIdForPhone(): Promise<string | null> {
    if (settlement?.id) return settlement.id
    const hits = await lookupResidentSettlements(phone)
    if (hits.length === 0) return null
    if (hits.length > 1) {
      throw new Error('Номер указан в нескольких сообществах. Обратитесь в УК.')
    }
    const pub = await fetchSettlementById(hits[0].settlement_id)
    if (pub) setSettlement(pub)
    return hits[0].settlement_id
  }

  function fillResident() {
    setTab('resident')
    setResidentSubTab('login')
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

  function openTestActivate() {
    setTab('resident')
    setPhone(TEST_NEW_RESIDENT_PHONE)
    void openCommunityLink(TEST_SOSNA_SETTLEMENT_ID)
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

  async function onResidentRegister(event: FormEvent) {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!isValidPhone(phone)) {
      setError('Укажите корректный телефон')
      return
    }
    if (!isStrongEnoughPassword(password) || password !== passwordRepeat) {
      setError('Пароль не короче 6 символов и должен совпадать в обоих полях')
      return
    }
    if (!consentPdn || !acceptPolicy) {
      setError('Отметьте оба согласия для продолжения регистрации')
      return
    }
    setBusy(true)
    try {
      const settlementId = await resolveSettlementIdForPhone()
      if (!settlementId) {
        setError(NOT_IN_RESIDENT_LIST_MESSAGE)
        return
      }
      const check = await checkWhitelistForSettlement(settlementId, phone)
      if (!check.found) {
        setError(NOT_IN_RESIDENT_LIST_MESSAGE)
        return
      }
      if (check.is_activated) {
        setResidentSubTab('login')
        setInfo('Этот телефон уже зарегистрирован. Войдите с паролем.')
        return
      }
      await activateResidentForSettlement(settlementId, phone, password, true)
    } catch (err) {
      setError(toUserError(err, 'Не удалось зарегистрироваться'))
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
    if (!ukRegisterReady) {
      setError('Заполните все поля и отметьте оба согласия')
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
              {tab === 'resident' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Житель</h2>
                  {settlement && residentSubTab === 'register' && (
                    <p className="rounded-xl bg-pine-50 px-3 py-2 text-sm font-medium text-pine-800">
                      Сообщество «{settlement.name}»
                    </p>
                  )}
                  <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setResidentSubTab('login')
                        setError('')
                      }}
                      className={`rounded-lg px-3 py-2 text-sm font-medium ${
                        residentSubTab === 'login' ? 'bg-white text-pine-900 shadow-sm' : 'text-stone-600'
                      }`}
                    >
                      Вход
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResidentSubTab('register')
                        setError('')
                      }}
                      className={`rounded-lg px-3 py-2 text-sm font-medium ${
                        residentSubTab === 'register' ? 'bg-white text-pine-900 shadow-sm' : 'text-stone-600'
                      }`}
                    >
                      Регистрация
                    </button>
                  </div>

                  {residentSubTab === 'login' && (
                    <form name="resident-login" onSubmit={onResidentLogin} className="space-y-4">
                      <PhoneField id="resident-phone" value={phone} onChange={setPhone} label="Телефон *" />
                      <Field id="resident-password" label="Пароль *">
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
                      <button
                        type="button"
                        className="min-h-11 text-sm text-pine-700 underline"
                        onClick={() => void openForgot()}
                      >
                        Забыли пароль?
                      </button>
                    </form>
                  )}

                  {residentSubTab === 'register' && (
                    <form name="resident-register" onSubmit={onResidentRegister} className="space-y-4">
                      <PhoneField id="register-phone" value={phone} onChange={setPhone} label="Телефон *" />
                      <Field id="register-password" label="Придумайте пароль *">
                        <input
                          id="register-password"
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
                      <Field id="register-password-repeat" label="Повторите пароль *">
                        <input
                          id="register-password-repeat"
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
                      <PdConsentCheckboxes
                        idPrefix="resident-reg"
                        consentPdn={consentPdn}
                        onConsentPdnChange={setConsentPdn}
                        acceptPolicy={acceptPolicy}
                        onAcceptPolicyChange={setAcceptPolicy}
                        onOpenPdnConsent={() => setLegalOpen('pdn-consent')}
                        onOpenPrivacyTerms={() => setLegalOpen('privacy-terms')}
                      />
                      <button
                        type="submit"
                        disabled={busy || !residentRegisterReady}
                        className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                      >
                        {busy ? 'Отправка...' : 'Зарегистрироваться'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {tab === 'uk' && ukView === 'login' && (
                <form name="uk-login" onSubmit={onUkLogin} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Вход УК</h2>
                  <Field id="uk-email" label="Email *">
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
                  <Field id="uk-password" label="Пароль *">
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
                  <Field id="uk-reg-email" label="Email *">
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
                  <Field id="uk-reg-password" label="Пароль *">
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
                  <Field id="uk-reg-password-repeat" label="Пароль ещё раз *">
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
                  <Field id="uk-secret" label="Кодовое слово *">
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
                  <PdConsentCheckboxes
                    idPrefix="uk-reg"
                    consentPdn={ukConsentPdn}
                    onConsentPdnChange={setUkConsentPdn}
                    acceptPolicy={ukAcceptPolicy}
                    onAcceptPolicyChange={setUkAcceptPolicy}
                    onOpenPdnConsent={() => setLegalOpen('pdn-consent')}
                    onOpenPrivacyTerms={() => setLegalOpen('privacy-terms')}
                  />
                  <button
                    type="submit"
                    disabled={busy || !ukRegisterReady}
                    className="w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
                  >
                    {busy ? 'Отправка...' : 'Зарегистрироваться'}
                  </button>
                  <button type="button" className="min-h-11 text-sm text-pine-700 underline" onClick={() => setUkView('login')}>
                    Уже есть аккаунт
                  </button>
                </form>
              )}

              {tab === 'uk' && ukView === 'recover' && (
                <form name="uk-recover" onSubmit={onUkRecover} className="space-y-4">
                  <h2 className="text-xl font-semibold text-pine-900">Восстановление пароля УК</h2>
                  <Field id="uk-rec-email" label="Email *">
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
                  <Field id="uk-rec-secret" label="Кодовое слово *">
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
                  <Field id="uk-rec-password" label="Новый пароль *">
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
                  <Field id="uk-rec-password-repeat" label="Повторите пароль *">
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
            </section>

            <section className="rounded-3xl border border-dashed border-pine-300 bg-white/80 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-pine-900">
                <ShieldCheck className="h-4 w-4" aria-hidden />
                Тестовые данные для проверки (КП «Сосновый берег»)
              </h2>
              <ul className="mt-3 space-y-1 text-sm text-stone-600">
                <li>УК: {TEST_UK_EMAIL} / {TEST_UK_PASSWORD}</li>
                <li>Житель уч. №42: {TEST_RESIDENT_PHONE} / {TEST_RESIDENT_PASSWORD}</li>
                <li>Новый житель (регистрация): {formatPhoneDisplay('+79997654321')}</li>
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
                  onClick={openTestActivate}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-pine-100 px-3 py-2 text-sm font-medium text-pine-800 sm:col-span-2"
                >
                  <ClipboardCopy className="h-4 w-4" aria-hidden />
                  Открыть регистрацию (тест)
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>

      {legalOpen === 'pdn-consent' && (
        <LegalDocModal title="Согласие на обработку персональных данных" onClose={() => setLegalOpen(null)}>
          {PDN_CONSENT_TEXT}
        </LegalDocModal>
      )}
      {legalOpen === 'privacy-terms' && (
        <LegalDocModal
          title="Политика конфиденциальности и пользовательское соглашение"
          onClose={() => setLegalOpen(null)}
        >
          {`${PRIVACY_POLICY_TEXT}\n\n${USER_AGREEMENT_TEXT}`}
        </LegalDocModal>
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
              Пароль жителя сбрасывает УК. Позвоните диспетчеру — после сброса зарегистрируйтесь снова во вкладке «Регистрация».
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
                Укажите телефон во вкладке «Вход» — подтянем контакты УК. Для теста: +7 (495) 000-11-22.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
