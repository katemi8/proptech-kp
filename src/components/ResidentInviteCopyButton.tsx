import { Copy } from 'lucide-react'
import { buildResidentChatInviteText, markInviteCopied } from '../utils/ukOnboarding'

type ResidentInviteCopyButtonProps = {
  settlementId: string
  settlementName: string
  onCopied?: () => void
  className?: string
}

export function ResidentInviteCopyButton({
  settlementId,
  settlementName,
  onCopied,
  className = '',
}: ResidentInviteCopyButtonProps) {
  async function copyInvite() {
    const text = buildResidentChatInviteText(settlementName, settlementId)
    await navigator.clipboard.writeText(text)
    markInviteCopied(settlementId)
    onCopied?.()
  }

  return (
    <button
      type="button"
      onClick={() => void copyInvite()}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-pine-200 bg-white px-3 py-2.5 text-sm font-medium text-pine-800 ${className}`}
    >
      <Copy className="h-4 w-4" aria-hidden />
      Скопировать приглашение в чат
    </button>
  )
}