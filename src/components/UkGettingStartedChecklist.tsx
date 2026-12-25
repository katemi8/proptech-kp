import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { fetchWhitelist } from '../lib/dataApi'
import {
  buildResidentChatInviteText,
  markInviteCopied,
  readInviteCopied,
  readOnboardingSuccessBannerDismissed,
} from '../utils/ukOnboarding'

type UkGettingStartedChecklistProps = {
  settlementId: string
  onOpenResidents: () => void
  refreshKey?: number
}

type StepId = 'residents' | 'chat'

export function UkGettingStartedChecklist({
  settlementId,
  onOpenResidents,
  refreshKey = 0,
}: UkGettingStartedChecklistProps) {
  const [residentCount, setResidentCount] = useState(0)
  const [chatDone, setChatDone] = useState(() => readInviteCopied(settlementId))
  const [successBannerDismissed, setSuccessBannerDismissed] = useState(() =>
    readOnboardingSuccessBannerDismissed(settlementId),
  )
  const chatText = buildResidentChatInviteText(settlementId)

  useEffect(() => {
    setChatDone(readInviteCopied(settlementId))
    setSuccessBannerDismissed(readOnboardingSuccessBannerDismissed(settlementId))
    void fetchWhitelist(settlementId)
      .then((residents) => setResidentCount(residents.length))
      .catch(() => setResidentCount(0))
  }, [settlementId, refreshKey])

  function markChatStepDone() {
    if (chatDone) return
    markInviteCopied(settlementId)
    setChatDone(true)
  }

  async function copyChatText() {
    await navigator.clipboard.writeText(chatText)
  }

  const steps: Array<{ id: StepId; label: string; done: boolean; action?: () => void }> = [
    {
      id: 'residents',
      label: 'Добавьте жителей в список — только они смогут войти в сервис по своему номеру телефона',
      done: residentCount > 0,
      action: onOpenResidents,
    },
    {
      id: 'chat',
      label: 'Отправьте жителям сообщение в общий чат со ссылкой на сервис',
      done: chatDone,
    },
  ]

  const doneCount = steps.filter((step) => step.done).length
  const allDone = doneCount === steps.length
  const progress = Math.round((doneCount / steps.length) * 100)

  if (allDone) {
    if (successBannerDismissed) return null
    return (
      <section className="mb-4 rounded-2xl border border-pine-100 bg-pine-50 p-4 text-sm text-pine-900">
        Отлично! Вы всё настроили, сообщество готово к работе
      </section>
    )
  }

  return (
    <section className="mb-4 rounded-2xl border border-pine-100 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-pine-900">Первые шаги</h2>
      <p className="mt-1 text-sm text-stone-600">
        Добавьте жителей и отправьте ссылку на сервис в общий чат посёлка
      </p>
      <p className="mt-2 text-sm text-stone-600">
        {doneCount} из {steps.length} выполнено
      </p>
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
            ) : step.id === 'chat' && !step.done ? (
              <div className="flex items-start gap-2 px-1 py-1.5">
                <button
                  type="button"
                  onClick={markChatStepDone}
                  className="mt-0.5 shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine-600"
                  aria-label="Отметить: сообщение в чат отправлено"
                >
                  <StepMark done={false} />
                </button>
                <span className="text-sm text-pine-900">{step.label}</span>
              </div>
            ) : (
              <div className="flex items-start gap-2 px-1 py-1.5">
                <StepMark done={step.done} />
                <span className={`text-sm ${step.done ? 'text-stone-500 line-through' : 'text-pine-900'}`}>
                  {step.label}
                </span>
              </div>
            )}
            {step.id === 'chat' && !step.done && (
              <div className="ml-7 mt-2">
                <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                  {chatText}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyChatText()}
                  className="mt-2 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-pine-200 bg-white text-pine-800 hover:bg-pine-50"
                  aria-label="Скопировать текст для чата"
                  title="Скопировать текст для чата"
                >
                  <Copy className="h-4 w-4" aria-hidden />
                </button>
              </div>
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