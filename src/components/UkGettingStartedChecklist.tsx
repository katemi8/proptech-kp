import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { fetchNews, fetchWhitelist, resetTestUkOnboarding } from '../lib/dataApi'
import {
  isTestSosnaSettlement,
  readInviteCopied,
  resetUkOnboardingLocal,
} from '../utils/ukOnboarding'

type UkGettingStartedChecklistProps = {
  settlementId: string
  onOpenResidents: () => void
  onOpenNews: () => void
  onOpenInvite: () => void
  refreshKey?: number
  onReset?: () => void
}

type StepId = 'residents' | 'news' | 'invite'

export function UkGettingStartedChecklist({
  settlementId,
  onOpenResidents,
  onOpenNews,
  onOpenInvite,
  refreshKey = 0,
  onReset,
}: UkGettingStartedChecklistProps) {
  const [residentCount, setResidentCount] = useState(0)
  const [newsCount, setNewsCount] = useState(0)
  const [inviteDone, setInviteDone] = useState(() => readInviteCopied(settlementId))
  const [resetBusy, setResetBusy] = useState(false)
  const [resetError, setResetError] = useState('')
  const testSettlement = isTestSosnaSettlement(settlementId)

  useEffect(() => {
    setInviteDone(readInviteCopied(settlementId))
    void Promise.all([fetchWhitelist(settlementId), fetchNews(settlementId)])
      .then(([residents, news]) => {
        setResidentCount(residents.length)
        setNewsCount(news.length)
      })
      .catch(() => {
        setResidentCount(0)
        setNewsCount(0)
      })
  }, [settlementId, refreshKey])

  const steps: Array<{ id: StepId; label: string; done: boolean; action?: () => void }> = [
    {
      id: 'residents',
      label: 'Добавьте жителей в список — только они смогут войти в сервис по своему номеру телефона',
      done: residentCount > 0,
      action: onOpenResidents,
    },
    {
      id: 'news',
      label: 'Отредактируйте приветственную новость или опубликуйте новую для всех жителей',
      done: newsCount > 0,
      action: onOpenNews,
    },
    {
      id: 'invite',
      label: 'Отправьте ссылку-приглашение в общий чат жителей',
      done: inviteDone,
      action: onOpenInvite,
    },
  ]

  const doneCount = steps.filter((step) => step.done).length
  const progress = Math.round((doneCount / steps.length) * 100)

  async function resetOnboarding() {
    if (
      !window.confirm(
        'Сбросить прогресс чек-листа для тестового сообщества? Будут удалены новости и все записи в списке жителей; шаг «Пригласить» сбросится в этом браузере.',
      )
    ) {
      return
    }
    setResetError('')
    setResetBusy(true)
    try {
      resetUkOnboardingLocal(settlementId)
      await resetTestUkOnboarding(settlementId)
      setInviteDone(false)
      setResidentCount(0)
      setNewsCount(0)
      onReset?.()
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Не удалось сбросить')
    } finally {
      setResetBusy(false)
    }
  }

  return (
    <section className="mb-4 rounded-2xl border border-pine-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-pine-900">Первые шаги</h2>
          <p className="mt-0.5 text-sm text-stone-600">
            {doneCount} из {steps.length} выполнено
          </p>
        </div>
        {testSettlement && (
          <button
            type="button"
            disabled={resetBusy}
            className="text-sm text-amber-800 underline disabled:opacity-50"
            onClick={() => void resetOnboarding()}
          >
            {resetBusy ? 'Сброс…' : 'Сбросить прогресс (тест)'}
          </button>
        )}
      </div>
      {resetError && <p className="mt-2 text-sm text-red-700">{resetError}</p>}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-pine-600 transition-all" style={{ width: `${progress}%` }} />
      </div>
      <ul className="mt-3 space-y-1.5">
        {steps.map((step) => (
          <li key={step.id}>
            {step.action && !step.done ? (
              <button
                type="button"
                onClick={step.action}
                className="flex w-full items-start gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-pine-50"
              >
                <StepMark done={step.done} />
                <span className="text-sm text-pine-900">{step.label}</span>
              </button>
            ) : (
              <div className="flex items-start gap-2 px-1 py-1.5">
                <StepMark done={step.done} />
                <span className={`text-sm ${step.done ? 'text-stone-500 line-through' : 'text-pine-900'}`}>{step.label}</span>
              </div>
            )}
            {step.id === 'invite' && !step.done && (
              <button
                type="button"
                className="ml-7 mt-0.5 text-sm font-medium text-pine-700 underline"
                onClick={step.action}
              >
                Скопировать текст с ссылкой на сервис
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function StepMark({ done }: { done: boolean }) {
  return (
    <span
      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
        done ? 'bg-pine-600 text-white' : 'border border-stone-300 bg-white'
      }`}
      aria-hidden
    >
      {done && <Check className="h-3 w-3" />}
    </span>
  )
}