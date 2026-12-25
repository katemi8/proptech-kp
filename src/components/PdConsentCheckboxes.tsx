import type { ReactNode } from 'react'

type PdConsentCheckboxesProps = {
  idPrefix: string
  consentPdn: boolean
  onConsentPdnChange: (value: boolean) => void
  acceptPolicy: boolean
  onAcceptPolicyChange: (value: boolean) => void
  onOpenPdnConsent: () => void
  onOpenPrivacyTerms: () => void
}

function ConsentRow({
  id,
  name,
  checked,
  onChange,
  children,
}: {
  id: string
  name: string
  checked: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-[44px] cursor-pointer gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 px-3 py-3.5 has-[:checked]:border-pine-300 has-[:checked]:bg-pine-50/50"
    >
      <input
        id={id}
        name={name}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-pine-700"
      />
      <span className="min-w-0 text-sm leading-snug text-stone-700">{children}</span>
    </label>
  )
}

export function PdConsentCheckboxes({
  idPrefix,
  consentPdn,
  onConsentPdnChange,
  acceptPolicy,
  onAcceptPolicyChange,
  onOpenPdnConsent,
  onOpenPrivacyTerms,
}: PdConsentCheckboxesProps) {
  return (
    <div className="space-y-2">
      <ConsentRow
        id={`${idPrefix}-pdn-consent`}
        name={`${idPrefix}-pdn-consent`}
        checked={consentPdn}
        onChange={onConsentPdnChange}
      >
        Я даю{' '}
        <button type="button" className="text-pine-700 underline underline-offset-2" onClick={onOpenPdnConsent}>
          согласие на обработку персональных данных
        </button>{' '}
        для пропускного режима и работы сервиса
      </ConsentRow>
      <ConsentRow
        id={`${idPrefix}-policy-accept`}
        name={`${idPrefix}-policy-accept`}
        checked={acceptPolicy}
        onChange={onAcceptPolicyChange}
      >
        Я ознакомлен(а) и принимаю{' '}
        <button type="button" className="text-pine-700 underline underline-offset-2" onClick={onOpenPrivacyTerms}>
          Политику конфиденциальности и пользовательское соглашение
        </button>
      </ConsentRow>
    </div>
  )
}