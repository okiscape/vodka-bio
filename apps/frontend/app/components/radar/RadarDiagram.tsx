'use client'

import './radar.css'

type Series = {
  label: string
  values: Record<string, number>
  kind?: 'you' | 'community'
}

type Props = {
  axes: string[]
  axisLabels?: Record<string, string>
  series: Series[]
  size?: number
}

function clampPct(n: number) {
  return Math.round(Math.min(100, Math.max(0, n)))
}

function sharePcts(values: Record<string, number> | undefined, a: string, b: string) {
  const left = values?.[a] ?? 0
  const right = values?.[b] ?? 0
  const sum = left + right
  if (sum <= 0) return { [a]: 0, [b]: 0 }
  const lp = Math.round((left / sum) * 100)
  return { [a]: lp, [b]: 100 - lp }
}

export default function RadarDiagram({ axes, axisLabels, series, size = 280 }: Props) {
  if (axes.length < 2) return null
  const n = axes.length
  const dual = n === 2
  const cx = size / 2
  const cy = size / 2
  const r = size * 0.32
  const angleStep = (Math.PI * 2) / n
  const primary = series.find((s) => s.kind === 'you') ?? series[0]
  const colors = ['#ffffff', '#ffffff']

  function point(i: number, scale: number) {
    const a = -Math.PI / 2 + i * angleStep
    return {
      x: cx + Math.cos(a) * r * scale,
      y: cy + Math.sin(a) * r * scale,
    }
  }

  const gridLevels = [0.25, 0.5, 0.75, 1]

  function polygonPath(scaleFn: (axis: string) => number) {
    return axes
      .map((axis, i) => {
        const p = point(i, scaleFn(axis) / 100)
        return `${p.x},${p.y}`
      })
      .join(' ')
  }

  function axisLabel(axis: string, pct: number) {
    const label = axisLabels?.[axis] ?? axis
    return (
      <div key={axis} className="radar-axis-label">
        <span className="title">{label}</span>
        <span className="pct">{pct}%</span>
      </div>
    )
  }

  if (dual) {
    const dualPct = sharePcts(primary?.values, axes[0], axes[1])
    return (
      <div className="radar-diagram dual">
        <div className="radar-dual">
          {axisLabel(axes[0], dualPct[axes[0]])}
          <div className="radar-bar">
            <div className="track" />
            {[0, 25, 50, 75, 100].map((m) => (
              <span key={m} className="tick" style={{ left: `${m}%` }}>
                <span className="n">{m}</span>
              </span>
            ))}
            {series.map((s, si) => {
              const left = s.values[axes[0]] ?? 0
              const right = s.values[axes[1]] ?? 0
              const sum = left + right
              const pos = sum <= 0 ? 50 : (right / sum) * 100
              return (
                <span
                  key={s.label}
                  className={`dot ${s.kind === 'you' || si === 0 ? 'you' : ''}`.trim()}
                  style={{ left: `${pos}%` }}
                />
              )
            })}
          </div>
          {axisLabel(axes[1], dualPct[axes[1]])}
        </div>
        <div className="radar-legend">
          {series.length > 1 && series.map((s, si) => (
            <span
              key={s.label}
              className={`radar-legend-item ${s.kind === 'you' || si === 0 ? 'you' : ''}`.trim()}
            >
              <span className="swatch" style={{ color: colors[si % colors.length] }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="radar-diagram">
      <div className="radar-plot">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img">
          {gridLevels.map((lvl) => (
            <polygon
              key={lvl}
              points={axes.map((_, i) => {
                const p = point(i, lvl)
                return `${p.x},${p.y}`
              }).join(' ')}
              fill="none"
              stroke="#ffffff30"
              strokeWidth={1}
            />
          ))}
          {axes.map((axis, i) => {
            const p = point(i, 1)
            return (
              <line
                key={axis}
                x1={cx}
                y1={cy}
                x2={p.x}
                y2={p.y}
                stroke="rgba(255,255,255,0.15)"
                strokeWidth={1}
              />
            )
          })}
          {series.map((s, si) => (
            <polygon
              key={s.label}
              points={polygonPath((axis) => Math.min(100, Math.max(0, s.values[axis] ?? 0)))}
              fill={si === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(136,136,136,0.06)'}
              stroke={colors[si % colors.length]}
              strokeWidth={1.5}
              strokeOpacity={si === 0 ? 0.9 : 0.5}
            />
          ))}
        </svg>
        {axes.map((axis, i) => {
          const lp = point(i, 1.38)
          return (
            <div
              key={axis}
              className="radar-axis-label"
              style={{ left: `${(lp.x / size) * 100}%`, top: `${(lp.y / size) * 100}%` }}
            >
              <span className="title">{axisLabels?.[axis] ?? axis}</span>
              <span className="pct">{clampPct(primary?.values[axis] ?? 0)}%</span>
            </div>
          )
        })}
      </div>
      <div className="radar-legend">
        {series.length > 1 && series.map((s, si) => (
          <span
            key={s.label}
            className={`radar-legend-item ${s.kind === 'you' || si === 0 ? 'you' : ''}`.trim()}
          >
            <span className="swatch" style={{ color: colors[si % colors.length] }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  )
}
