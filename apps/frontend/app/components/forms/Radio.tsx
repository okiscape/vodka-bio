'use client'

import './radio.css'

type Option = { id: string; label: string }

type Props = {
  name: string
  value: string
  options: Option[]
  onChange: (id: string) => void
  className?: string
}

export default function QnsRadio({ name, value, options, onChange, className = '' }: Props) {
  return (
    <div className={`qns-radio ${className}`.trim()} role="radiogroup">
      {options.map((opt) => {
        const selected = value === opt.id
        return (
          <label key={opt.id} className={`qns-radio-option ${selected ? 'selected' : ''}`.trim()}>
            <input
              type="radio"
              className="qns-radio-input"
              name={name}
              value={opt.id}
              checked={selected}
              onChange={() => onChange(opt.id)}
            />
            <span className="qns-radio-label">{opt.label}</span>
          </label>
        )
      })}
    </div>
  )
}
