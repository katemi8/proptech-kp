import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { fetchNews, fetchWhitelist } from '../lib/dataApi'
import {
  buildResidentChatInviteText,
  markInviteCopied,
  readInviteCopied,
} from '../utils/ukOnboarding'

type UkGettingStartedChecklistProps = {
  settlementId: string
  settlementName: string
  onOpenResidents: () => void
  onOpenNews: () => void
  onChatCopied?: () => void
  refreshKey?: number
}

type StepId = 'residents' | 'news' | 'chat'

export function UkGettingStartedChecklist({
  settlementId,
  settlementName,
  onOpenResidents,
  onOpenNews,
  onChatCopied,
  refreshKey = 0,
}: UkGettingStartedChecklistProps) {
  const [residentCount, setResidentCount] = useState(0)
  const [newsCount, setNewsCount] = useState(0)
  const [chatDone, setChatDone] = useState(() => readInviteCopied(settlementId))
  const chatText = buildResidentChatInviteText(settlementName, settlementId)

  useEffect(() => {
    setChatDone(readInviteCopied(settlementId))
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
      id: 'chat',
      label: 'Отправьте жителям сообщение в общий чат с ссылкой на сервис',
      done: chatDone,
    },
  ]

  const doneCount = steps.filter((step) => step.done).length
  const progress = Math.round((doneCount / steps.length) * 100)

  async function copyChatText() {
    await navigator.clipboard.writeText(chatText)
    markInviteCopied(settlementId)
    setChatDone(true)
    onChatCopied?.()
  }

  return (
    <section className="mb-4 rounded-2xl border border-pine-100 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-pine-900">Первые шаги</h2>
      <p className="mt-1 text-sm text-stone-600">
        Управляйте пропусками на КПП, списком жителей, новостями и обращениями из одного окна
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
            ) : (
              <div className="flex items-start gap-2 px-1 py-1.5">
                <StepMark done={step.done} />
                <span className={`text-sm ${step.done ? 'text-stone-500 line-through' : 'text-pine-900'}`}>
                  {step.label}
                </span>
              </div>
            )}
            {step.id === 'chat' && (
              <div className="ml-7 mt-2 space-y-2">
                <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                  {chatText}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyChatText()}
                  className="inline-flex items-center gap-2 rounded-xl bg-pine-700 px-3 py-2 text-sm font-medium text-white"
                >
                  <Copy className="h-4 w-4" aria-hidden />
                  Скопировать текст для чата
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