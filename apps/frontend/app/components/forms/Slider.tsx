'use client'

import './slider.css'

type Props = {
  value: number
  min: number
  max: number
  leftLabel?: string
  rightLabel?: string
  onChange: (n: number) => void
  className?: string
}

export default function QnsSlider({
  value,
  min,
  max,
  leftLabel,
  rightLabel,
  onChange,
  className = '',
}: Props) {
  const span = Math.max(1, max - min)
  const pct = ((value - min) / span) * 100
  const steps: number[] = []
  for (let n = min; n <= max; n += 1) steps.push(n)

  return (
    <div className={`qns-slider ${className}`.trim()}>
      {(leftLabel || rightLabel) && (
        <div className="qns-slider-labels">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}

      <div className="qns-slider-track-wrap">
        <div className="qns-slider-track" aria-hidden>
          <span className="qns-slider-fill" style={{ width: `${pct}%` }} />
          <span className="qns-slider-thumb" style={{ left: `${pct}%` }} />
        </div>
        <input
          type="range"
          className="qns-slider-input"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
        />
      </div>

      <div className="qns-slider-steps" role="group" aria-label="Slider steps">
        {steps.map((n) => (
          <button
            key={n}
            type="button"
            className={value === n ? 'active' : ''}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}