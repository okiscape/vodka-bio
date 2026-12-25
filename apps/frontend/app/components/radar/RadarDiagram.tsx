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

export default function RadarDiagram({ axes, axisLabels, series, size = 280 }: Props) {
  if (axes.length < 2) return null
  const n = axes.length
  const cx = size / 2
  const cy = size / 2
  const r = size * 0.32
  const angleStep = (Math.PI * 2) / n
  const primary = series.find((s) => s.kind === 'you') ?? series[0]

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

  const colors = ['#ffffff', '#ffffff']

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
          const label = axisLabels?.[axis] ?? axis
          const lp = point(i, 1.38)
          const pct = Math.round(Math.min(100, Math.max(0, primary?.values[axis] ?? 0)))
          return (
            <div
              key={axis}
              className="radar-axis-label"
              style={{ left: `${(lp.x / size) * 100}%`, top: `${(lp.y / size) * 100}%` }}
            >
              <span className="title">{label}</span>
              <span className="pct">{pct}%</span>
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
