import { useState, type FormEvent } from 'react'
import { PhoneField } from './PhoneField'
import { inputClass } from './ui'
import { addWhitelistResident, createNews } from '../lib/dataApi'
import {
  encodeNewsBody,
  NEWS_BADGE_OPTIONS,
  type NewsBadgeKind,
} from '../utils/newsBadge'
import { WELCOME_NEWS_BODY, WELCOME_NEWS_TITLE } from '../utils/ukOnboarding'
import { normalizePhone, sanitizePlainText } from '../utils/validation'

export function UkAddResidentForm({
  settlementId,
  onSuccess,
}: {
  settlementId: string
  onSuccess: () => void
}) {
  const [unit, setUnit] = useState('')
  const [phone, setPhone] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const normalized = normalizePhone(phone)
    if (!unit.trim() || !normalized) {
      setError('Укажите участок и корректный телефон')
      return
    }
    setBusy(true)
    try {
      await addWhitelistResident(settlementId, sanitizePlainText(unit), normalized, sanitizePlainText(fullName))
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void onSubmit(event)}>
      <label className="text-sm font-medium">
        Участок *
        <input
          className={inputClass}
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          required
          maxLength={20}
          placeholder="Например: Участок 42А"
        />
      </label>
      <PhoneField id="uk-modal-resident-phone" name="phone" autoComplete="tel" label="Телефон *" value={phone} onChange={setPhone} />
      <label className="text-sm font-medium md:col-span-2">
        ФИО *
        <input
          className={inputClass}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          required
          maxLength={100}
          placeholder="Например: Иванов Иван Иванович"
        />
      </label>
      {error && <p className="text-sm text-red-700 md:col-span-2">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="md:col-span-2 w-full rounded-xl bg-pine-700 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {busy ? 'Сохранение...' : 'Добавить жителя'}
      </button>
    </form>
  )
}

export function UkPublishNewsForm({
  settlementId,
  onSuccess,
  showWelcomeTemplate = true,
}: {
  settlementId: string
  onSuccess: () => void
  showWelcomeTemplate?: boolean
}) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [badgeKind, setBadgeKind] = useState<NewsBadgeKind>('announcement')
  const [pinned, setPinned] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const titleLen = sanitizePlainText(title).length
  const contentLen = sanitizePlainText(content).length
  const canPublish = titleLen >= 5 && contentLen >= 10 && !busy

  function applyWelcomeTemplate() {
    setTitle(WELCOME_NEWS_TITLE)
    setContent(WELCOME_NEWS_BODY)
    setBadgeKind('announcement')
    setPinned(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canPublish) return
    setError('')
    setBusy(true)
    try {
      await createNews(
        settlementId,
        sanitizePlainText(title),
        encodeNewsBody(badgeKind, sanitizePlainText(content)),
        pinned,
      )
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось опубликовать')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
      {showWelcomeTemplate && (
        <button
          type="button"
          onClick={applyWelcomeTemplate}
          className="rounded-xl border border-pine-200 bg-pine-50 px-3 py-2 text-sm font-medium text-pine-800"
        >
          Подставить приветственный шаблон
        </button>
      )}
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
                name="news-badge-modal"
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
      {!canPublish && !busy && (
        <p className="text-xs text-stone-500">Минимум 5 символов в заголовке и 10 в описании</p>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={!canPublish}
        className="w-full rounded-xl bg-pine-700 px-4 py-2.5 font-medium text-white disabled:opacity-60"
      >
        {busy ? 'Отправка...' : 'Опубликовать'}
      </button>
    </form>
  )
}