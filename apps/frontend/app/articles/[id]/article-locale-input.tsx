'use client'

export default function ArticleLocaleSelect({
  locales,
  active,
  onChange,
}: {
  locales: string[]
  active: string
  onChange?: (loc: string) => void
}) {
  if (locales.length <= 1) return null

  return (
    <div className="locale-picker">
      <label htmlFor="article-loc" className="locale-picker-label">
        locale
      </label>
      <select
        id="article-loc"
        name="loc"
        value={active}
        className="locale-picker-select"
        onChange={(e) => {
          const next = e.target.value
          if (onChange) {
            onChange(next)
            return
          }
          const u = new URL(window.location.href)
          u.searchParams.set('loc', next)
          window.location.assign(u)
        }}
      >
        {locales.map((code) => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
      </select>
    </div>
  )
}