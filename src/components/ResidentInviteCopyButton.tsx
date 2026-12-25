import { Copy } from 'lucide-react'
import { buildResidentChatInviteText } from '../utils/ukOnboarding'

type ResidentInviteCopyButtonProps = {
  settlementId: string
  onCopied?: () => void
  className?: string
}

export function ResidentInviteCopyButton({
  settlementId,
  onCopied,
  className = '',
}: ResidentInviteCopyButtonProps) {
  async function copyInvite() {
    const text = buildResidentChatInviteText(settlementId)
    await navigator.clipboard.writeText(text)
    onCopied?.()
  }

  return (
    <button
      type="button"
      onClick={() => void copyInvite()}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-pine-200 bg-white px-3 py-2.5 text-sm font-medium text-pine-800 ${className}`}
    >
      <Copy className="h-4 w-4" aria-hidden />
      Скопировать текст для чата
    </button>
  )
}