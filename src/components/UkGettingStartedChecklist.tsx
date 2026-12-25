import { useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { fetchNews, fetchWhitelist } from '../lib/dataApi'
import {
  markInviteCopied,
  readChecklistHidden,
  readInviteCopied,
  setChecklistHidden,
  buildResidentChatInviteText,
} from '../utils/ukOnboarding'
import type { UkTab } from '../utils/appHash'

type UkGettingStartedChecklistProps = {
  settlementId: string
  settlementName: string
  inviteCode: string
  onNavigate: (tab: UkTab, options?: { focusNewsForm?: boolean }) => void
  onNotice: (message: string) => void
}

type StepId = 'created' | 'residents' | 'news' | 'invite'

export function UkGettingStartedChecklist({
  settlementId,
  settlementName,
  inviteCode,
  onNavigate,
  onNotice,
}: UkGettingStartedChecklistProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [hidden, setHidden] = useState(() => readChecklistHidden(settlementId))
  const [residentCount, setResidentCount] = useState(0)
  const [newsCount, setNewsCount] = useState(0)
  const [inviteDone, setInviteDone] = useState(() => readInviteCopied(settlementId))

  useEffect(() => {
    setHidden(readChecklistHidden(settlementId))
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
  }, [settlementId])

  const steps: Array<{ id: StepId; label: string; done: boolean; action?: () => void }> = [
    { id: 'created', label: 'Посёлок создан и настроен', done: true },
    {
      id: 'residents',
      label: 'Добавьте жителей в реестр (Whitelist)',
      done: residentCount > 0,
      action: () => onNavigate('residents'),
    },
    {
      id: 'news',
      label: 'Опубликуйте первую новость',
      done: newsCount > 0,
      action: () => onNavigate('news', { focusNewsForm: true }),
    },
    {
      id: 'invite',
      label: 'Отправьте приглашение в чат посёлка',
      done: inviteDone,
      action: () => {
        void navigator.clipboard
          .writeText(buildResidentChatInviteText(settlementName, inviteCode))
          .then(() => {
            markInviteCopied(settlementId)
            setInviteDone(true)
            onNotice('Текст скопирован!')
          })
      },
    },
  ]

  const doneCount = steps.filter((step) => step.done).length
  const progress = Math.round((doneCount / steps.length) * 100)

  if (hidden) {
    return (
      <button
        type="button"
        className="mb-4 text-sm font-medium text-pine-700 underline"
        onClick={() => {
          setChecklistHidden(settlementId, false)
          setHidden(false)
        }}
      >
        Показать чек-лист запуска
      </button>
    )
  }

  return (
    <section className="mb-4 rounded-2xl border border-pine-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-pine-900">Запуск посёлка: шаг за шагом</h2>
          <p className="mt-0.5 text-sm text-stone-600">
            {doneCount} из {steps.length} выполнено
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-sm text-stone-600 underline"
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            {collapsed ? 'Развернуть' : 'Свернуть'}
          </button>
          <button
            type="button"
            className="text-sm text-stone-600 underline"
            onClick={() => {
              setChecklistHidden(settlementId, true)
              setHidden(true)
            }}
          >
            Скрыть подсказки
          </button>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-pine-600 transition-all" style={{ width: `${progress}%` }} />
      </div>
      {!collapsed && (
        <ul className="mt-4 space-y-2">
          {steps.map((step) => (
            <li key={step.id}>
              {step.action && !step.done ? (
                <button
                  type="button"
                  onClick={step.action}
                  className="flex w-full items-start gap-2 rounded-xl px-2 py-2 text-left hover:bg-pine-50"
                >
                  <StepMark done={step.done} />
                  <span className="text-sm text-pine-900">{step.label}</span>
                </button>
              ) : (
                <div className="flex items-start gap-2 px-2 py-2">
                  <StepMark done={step.done} />
                  <span className={`text-sm ${step.done ? 'text-stone-500 line-through' : 'text-pine-900'}`}>{step.label}</span>
                </div>
              )}
              {step.id === 'invite' && !step.done && !collapsed && (
                <button
                  type="button"
                  className="ml-8 mt-1 text-sm font-medium text-pine-700 underline"
                  onClick={step.action}
                >
                  Скопировать текст приглашения для WhatsApp/Telegram
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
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