import { Copy } from 'lucide-react'
import { buildResidentChatInviteText, markInviteCopied } from '../utils/ukOnboarding'

type ResidentInviteCardProps = {
  settlementId: string
  settlementName: string
  onCopied?: () => void
}

export function ResidentInviteCard({ settlementId, settlementName, onCopied }: ResidentInviteCardProps) {
  const text = buildResidentChatInviteText(settlementName, settlementId)

  async function copyInvite() {
    await navigator.clipboard.writeText(text)
    markInviteCopied(settlementId)
    onCopied?.()
  }

  return (
    <div className="rounded-2xl border border-pine-100 bg-pine-50/60 p-4">
      <h3 className="text-base font-semibold text-pine-900">Приглашение в общий чат</h3>
      <p className="mt-1 text-sm text-stone-600">
        Готовый текст для WhatsApp или Telegram — с названием сообщества и ссылкой на сервис (без паролей и кодов).
      </p>
      <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-white p-3 text-xs text-stone-700">{text}</pre>
      <button
        type="button"
        onClick={() => void copyInvite()}
        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-pine-700 px-4 py-2.5 text-sm font-medium text-white"
      >
        <Copy className="h-4 w-4" aria-hidden />
        Скопировать приглашение
      </button>
    </div>
  )
}