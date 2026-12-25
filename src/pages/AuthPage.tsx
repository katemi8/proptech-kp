import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Building2, Home, Trees } from 'lucide-react'
import {
  activateResidentForSettlement,
  checkWhitelistForSettlement,
  fetchSettlementById,
  isTransientNetworkError,
  loginResident,
  loginUk,
  lookupResidentSettlements,
  recoverResident,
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
  RESIDENT_ALREADY_REGISTERED_MESSAGE,
  PDN_CONSENT_TEXT,
  PRIVACY_POLICY_TEXT,
  USER_AGREEMENT_TEXT,
} from '../utils/legalTexts'
import { isStrongEnoughPassword, isValidPhone, sanitizeText } from '../utils/validation'

type RoleTab = 'resident' | 'uk'
type ResidentSubTab = 'login' | 'register' | 'recover'
type UkView = 'login' | 'register' | 'recover'

const DEMO_RESIDENT_PHONE = '+7 (999) 555-44-33'
const DEMO_RESIDENT_PASSWORD = '123456'
const DEMO_RESIDENT_CODE_WORD = 'Барсик'
const DEMO_UK_EMAIL = 'uk@sosna.ru'
const DEMO_UK_PASSWORD = '123456'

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
  const [residentCodeWord, setResidentCodeWord] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [legalOpen, setLegalOpen] = useState<'pdn-consent' | 'privacy-terms' | null>(null)

  const residentRegisterReady =
    consentPdn &&
    acceptPolicy &&
    isValidPhone(phone) &&
    isStrongEnoughPassword(password) &&
    password === passwordRepeat &&
    sanitizeText(residentCodeWord).length >= 3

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

  async function loginAsDemoResident() {
    setTab('resident')
    setResidentSubTab('login')
    setError('')
    setInfo('')
    setBusy(true)
    try {
      try {
        await loginResident(DEMO_RESIDENT_PHONE, DEMO_RESIDENT_PASSWORD)
        return
      } catch (loginErr) {
        const loginMessage = loginErr instanceof Error ? loginErr.message : 'Не удалось войти'
        if (isTransientNetworkError(loginMessage)) {
          throw new Error(
            'С телефона не удалось связаться с Supabase (LTE/VPN/фильтры). На ПК вход уже работает — попробуйте Wi‑Fi или вручную: +7 (999) 555-44-33, пароль 123456.',
          )
        }
        if (!/Неверный телефон|пароль/i.test(loginMessage)) {
          throw loginErr
        }
        await activateResidentForSettlement(
          TEST_SOSNA_SETTLEMENT_ID,
          DEMO_RESIDENT_PHONE,
          DEMO_RESIDENT_PASSWORD,
          DEMO_RESIDENT_CODE_WORD,
          true,
        )
      }
    } catch (err) {
      setError(toUserError(err, 'Демо-житель недоступен. Выполните patch-resident-secret-word-demo.sql в Supabase.'))
    } finally {
      setBusy(false)
    }
  }

  async function loginAsDemoUk() {
    setTab('uk')
    setUkView('login')
    setError('')
    setInfo('')
    setBusy(true)
    try {
      await loginUk(DEMO_UK_EMAIL, DEMO_UK_PASSWORD)
    } catch (err) {
      setError(toUserError(err, 'Демо-УК недоступна. Выполните SQL-скрипт в Supabase.'))
    } finally {
      setBusy(false)
    }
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
    if (sanitizeText(residentCodeWord).length < 3) {
      setError('Укажите кодовое слово (не короче 3 символов)')
      return
    }
    if (!consentPdn || !acceptPolicy) {
      setError('Отметьте оба согласия для продолжения регистрации')
      return
    }
    setBusy(true)
    try {
      const hits = await lookupResidentSettlements(phone)
      if (hits.length === 0) {
        setError(NOT_IN_RESIDENT_LIST_MESSAGE)
        return
      }
      let settlementId: string
      if (settlement?.id) {
        if (!hits.some((row) => row.settlement_id === settlement.id)) {
          setError(NOT_IN_RESIDENT_LIST_MESSAGE)
          return
        }
        settlementId = settlement.id
      } else if (hits.length > 1) {
        setError('Номер указан в нескольких сообществах. Обратитесь в УК.')
        return
      } else {
        settlementId = hits[0].settlement_id
      }
      const check = await checkWhitelistForSettlement(settlementId, phone)
      if (!check.found) {
        setError(NOT_IN_RESIDENT_LIST_MESSAGE)
        return
      }
      if (check.is_activated) {
        setResidentSubTab('login')
        setError('')
        setInfo(RESIDENT_ALREADY_REGISTERED_MESSAGE)
        return
      }
      await activateResidentForSettlement(settlementId, phone, password, residentCodeWord, true)
    } catch (err) {
      setError(toUserError(err, 'Не удалось зарегистрироваться'))
    } finally {
      setBusy(false)
    }
  }

  async function onResidentRecover(event: FormEvent) {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!isValidPhone(phone)) {
      setError('Укажите корректный телефон')
      return
    }
    if (sanitizeText(residentCodeWord).length < 3) {
      setError('Укажите кодовое слово')
      return
    }
    if (!isStrongEnoughPassword(password) || password !== passwordRepeat) {
      setError('Новый пароль не короче 6 символов и должен совпадать')
      return
    }
    setBusy(true)
    try {
      await recoverResident(phone, residentCodeWord, password)
      setResidentSubTab('login')
      setInfo('Пароль обновлён. Войдите с новым паролем.')
      setPassword('')
      setPasswordRepeat('')
    } catch (err) {
      setError(toUserError(err, 'Не удалось восстановить пароль'))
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
                  {residentSubTab === 'recover' ? (
                    <form name="resident-recover" onSubmit={onResidentRecover} className="space-y-4">
                      <h3 className="text-lg font-semibold text-pine-900">Восстановление пароля жителя</h3>
                      <PhoneField id="resident-rec-phone" value={phone} onChange={setPhone} label="Телефон *" />
                      <Field id="resident-rec-code-word" label="Кодовое слово *">
                        <input
                          id="resident-rec-code-word"
                          name="code-word"
                          type="text"
                          autoComplete="off"
                          required
                          minLength={3}
                          maxLength={50}
                          placeholder="Кодовое слово при регистрации"
                          value={residentCodeWord}
                          onChange={(event) => setResidentCodeWord(event.target.value)}
                          className={inputClass}
                        />
                      </Field>
                      <Field id="resident-rec-password" label="Новый пароль *">
                        <input
                          id="resident-rec-password"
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
                      <Field id="resident-rec-password-repeat" label="Повторите новый пароль *">
                        <input
                          id="resident-rec-password-repeat"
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
                      <button
                        type="button"
                        className="min-h-11 text-sm text-pine-700 underline"
                        onClick={() => {
                          setResidentSubTab('login')
                          setError('')
                        }}
                      >
                        Назад ко входу
                      </button>
                    </form>
                  ) : (
                    <>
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
                        onClick={() => {
                          setResidentSubTab('recover')
                          setError('')
                          setInfo('')
                        }}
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
                      <Field id="register-code-word" label="Кодовое слово *">
                        <input
                          id="register-code-word"
                          name="code-word"
                          type="text"
                          autoComplete="off"
                          required
                          minLength={3}
                          maxLength={50}
                          placeholder="Например: Барсик (нужно для сброса пароля)"
                          value={residentCodeWord}
                          onChange={(event) => setResidentCodeWord(event.target.value)}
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
                    </>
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

            <section className="rounded-3xl border border-dashed border-pine-200 bg-white/90 p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-pine-900">
                Для демо: ниже можно посмотреть работу продукта с уже заполненными данными
              </h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loginAsDemoResident()}
                  className="rounded-xl bg-pine-700 px-3 py-2.5 text-sm font-medium text-white disabled:opacity-60"
                >
                  Войти как житель
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loginAsDemoUk()}
                  className="rounded-xl bg-pine-700 px-3 py-2.5 text-sm font-medium text-white disabled:opacity-60"
                >
                  Войти как УК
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

    </div>
  )
}
