import { formatPhoneMask } from '../utils/validation'

type PhoneFieldProps = {
  id: string
  name?: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  required?: boolean
  error?: string
}

export function PhoneField({
  id,
  name = 'username',
  label,
  value,
  onChange,
  autoComplete = 'username',
  required = true,
  error,
}: PhoneFieldProps) {
  return (
    <label className="block text-sm font-medium text-stone-700" htmlFor={id}>
      {label}
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        required={required}
        placeholder="Например: +7 (999) 123-45-67"
        maxLength={18}
        value={value}
        onChange={(event) => onChange(formatPhoneMask(event.target.value))}
        className={`mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-base outline-none ring-pine-600 focus:ring-2 ${
          error ? 'border-red-400' : 'border-stone-300'
        }`}
      />
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </label>
  )
}
