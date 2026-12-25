type PdConsentCheckboxesProps = {
  idPrefix: string
  consentPdn: boolean
  onConsentPdnChange: (value: boolean) => void
  acceptPolicy: boolean
  onAcceptPolicyChange: (value: boolean) => void
  onOpenPdnConsent: () => void
  onOpenPrivacyTerms: () => void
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
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm text-stone-700">
        <input
          id={`${idPrefix}-pdn-consent`}
          name={`${idPrefix}-pdn-consent`}
          type="checkbox"
          checked={consentPdn}
          onChange={(event) => onConsentPdnChange(event.target.checked)}
          className="mt-1"
        />
        <span>
          Я даю{' '}
          <button type="button" className="text-pine-700 underline" onClick={onOpenPdnConsent}>
            согласие на обработку персональных данных
          </button>{' '}
          для организации пропускного режима и работы сервиса
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm text-stone-700">
        <input
          id={`${idPrefix}-policy-accept`}
          name={`${idPrefix}-policy-accept`}
          type="checkbox"
          checked={acceptPolicy}
          onChange={(event) => onAcceptPolicyChange(event.target.checked)}
          className="mt-1"
        />
        <span>
          Я ознакомлен(а) и принимаю{' '}
          <button type="button" className="text-pine-700 underline" onClick={onOpenPrivacyTerms}>
            Политику конфиденциальности и пользовательское соглашение
          </button>
        </span>
      </label>
    </div>
  )
}