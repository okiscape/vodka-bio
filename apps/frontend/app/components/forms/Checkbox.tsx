'use client'

import './checkbox.css'

type Option = { id: string; label: string }

type Props = {
  value: string[]
  options: Option[]
  onChange: (ids: string[]) => void
  className?: string
}

export default function QnsCheckbox({ value, options, onChange, className = '' }: Props) {
  function toggle(id: string) {
    if (value.includes(id)) {
      onChange(value.filter((x) => x !== id))
    } else {
      onChange([...value, id])
    }
  }

  return (
    <div className={`qns-checkbox ${className}`.trim()}>
      {options.map((opt) => {
        const selected = value.includes(opt.id)
        return (
          <label key={opt.id} className={`qns-checkbox-option ${selected ? 'selected' : ''}`.trim()}>
            <input
              type="checkbox"
              className="qns-checkbox-input"
              checked={selected}
              onChange={() => toggle(opt.id)}
            />
            <span className="qns-checkbox-label">{opt.label}</span>
          </label>
        )
      })}
    </div>
  )
}
