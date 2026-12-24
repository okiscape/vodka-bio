'use client'

import './input.css'

type Props = {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  multiline?: boolean
  maxLength?: number
  className?: string
  id?: string
}

export default function QnsInput({
  value,
  onChange,
  placeholder,
  multiline,
  maxLength,
  className = '',
  id,
}: Props) {
  return (
    <div className={`qns-input ${className}`.trim()}>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  )
}