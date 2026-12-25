import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { fetchWhitelist } from '../lib/dataApi'

type UkGettingStartedChecklistProps = {
  settlementId: string
  onOpenResidents: () => void
  refreshKey?: number
}

export function UkGettingStartedChecklist({
  settlementId,
  onOpenResidents,
  refreshKey = 0,
}: UkGettingStartedChecklistProps) {
  const [residentCount, setResidentCount] = useState(0)

  useEffect(() => {
    void fetchWhitelist(settlementId)
      .then((residents) => setResidentCount(residents.length))
      .catch(() => setResidentCount(0))
  }, [settlementId, refreshKey])

  const stepDone = residentCount > 0

  if (stepDone) {
    return (
      <section className="mb-4 rounded-2xl border border-pine-100 bg-pine-50 p-4 text-sm text-pine-900">
        Отлично! Вы всё настроили, сообщество готово к работе
      </section>
    )
  }

  return (
    <section className="mb-4 rounded-2xl border border-pine-100 bg-white p-4 shadow-sm">
      <p className="font-semibold text-pine-900">С чего начать</p>
      <p className="mt-1 text-sm text-stone-600">
        Прогресс: {stepDone ? 1 : 0} из 1 ({stepDone ? 100 : 0}%)
      </p>
      <ul className="mt-3 space-y-2">
        <li>
          <button
            type="button"
            onClick={onOpenResidents}
            className="flex w-full items-start gap-3 rounded-xl border border-stone-200 px-3 py-3 text-left hover:border-pine-200"
          >
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                stepDone ? 'border-pine-600 bg-pine-600 text-white' : 'border-stone-300'
              }`}
            >
              {stepDone && <Check className="h-3 w-3" aria-hidden />}
            </span>
            <span className="text-sm text-pine-900">
              Добавьте жителей в список — только они смогут войти в сервис по своему номеру телефона
            </span>
          </button>
        </li>
      </ul>
    </section>
  )
}