import { useEffect, useState, type FormEvent } from 'react'
import { PhoneField } from './PhoneField'
import { Modal, inputClass } from './ui'
import { createSettlement, updateSettlement } from '../lib/dataApi'
import {
  formatPhoneDisplay,
  isValidPhone,
  normalizePhone,
  sanitizePlainText,
} from '../utils/validation'

function formatContactsInput(value: string): string {
  const normalized = normalizePhone(value)
  if (normalized) return formatPhoneDisplay(normalized)
  return value.trim()
}

type UkSettlementFormModalProps =
  | {
      mode: 'create'
      settlementId?: undefined
      initialName?: undefined
      initialContacts?: undefined
      onClose: () => void
      onSaved: (settlementId: string) => Promise<void>
    }
  | {
      mode: 'edit'
      settlementId: string
      initialName: string
      initialContacts: string
      onClose: () => void
      onSaved: (settlementId: string) => Promise<void>
    }

export function UkSettlementFormModal(props: UkSettlementFormModalProps) {
  const { mode, onClose, onSaved } = props
  const [name, setName] = useState(props.mode === 'edit' ? props.initialName : '')
  const [contacts, setContacts] = useState(() =>
    props.mode === 'edit' ? formatContactsInput(props.initialContacts) : '',
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const editId = props.mode === 'edit' ? props.settlementId : ''
  const editInitialName = props.mode === 'edit' ? props.initialName : ''
  const editInitialContacts = props.mode === 'edit' ? props.initialContacts : ''

  useEffect(() => {
    if (mode !== 'edit') return
    setName(editInitialName)
    setContacts(formatContactsInput(editInitialContacts))
  }, [mode, editId, editInitialName, editInitialContacts])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const cleanName = sanitizePlainText(name)
    if (!cleanName) {
      setError('Укажите название сообщества')
      return
    }
    if (!isValidPhone(contacts)) {
      setError('Укажите корректный телефон УК для жителей')
      return
    }
    const normalized = normalizePhone(contacts)
    if (!normalized) {
      setError('Укажите корректный телефон УК для жителей')
      return
    }
    const cleanContacts = formatPhoneDisplay(normalized)
    setBusy(true)
    setError('')
    try {
      if (mode === 'create') {
        const created = await createSettlement(cleanName, cleanContacts)
        await onSaved(created.id)
      } else {
        await updateSettlement(props.settlementId, cleanName, cleanContacts)
        await onSaved(props.settlementId)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'create' ? 'Новое сообщество' : 'Редактирование сообщества'
  const submitLabel = mode === 'create' ? 'Создать' : 'Сохранить'

  return (
    <Modal title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <label className="block text-sm font-medium text-stone-700">
          Название сообщества *
          <input
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            placeholder="Например: Сосновый берег"
            autoComplete="organization"
          />
        </label>
        <PhoneField
          id="uk-settlement-contacts"
          name="uk-contacts"
          label="Контакты УК для жителей *"
          value={contacts}
          onChange={setContacts}
          autoComplete="tel"
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[46px] rounded-xl bg-pine-700 px-4 py-3 text-base font-medium text-white disabled:opacity-60 sm:text-sm"
        >
          {busy ? 'Сохранение...' : submitLabel}
        </button>
      </form>
    </Modal>
  )
}