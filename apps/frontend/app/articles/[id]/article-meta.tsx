'use client'

import { isRecent } from '../funcs'
import { articleLocaleKeys } from '../content-doc'
import { ArticleItem } from '../types'
import ArticleHeadingMap from './article-heading-map'
import ArticleLocaleSelect from './article-locale-input'

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function ArticleMeta({
  item,
  locale,
  className,
  words,
  readMin,
  onLocaleChange,
  locked,
}: {
  item: ArticleItem
  locale: string
  className: string
  words?: number
  readMin?: number
  onLocaleChange?: (loc: string) => void
  locked?: boolean
}) {
  const localeKeys = articleLocaleKeys(item)
  const scores = item.scores ?? []

  return (
    <div className={'meta ' + className}>
      {!locked && (
        <ArticleLocaleSelect locales={localeKeys} active={locale} onChange={onLocaleChange} />
      )}
      {item.banner && (
        <img
          src={item.banner}
          alt={item.title}
          className="banner"
        />
      )}
      <div className="title-row">
        <p className="title">{item.title}</p>
        {isRecent(item.updated_at) && (
          <p className="recent">recently updated</p>
        )}
      </div>
      <div className="dates">
        <p>created {fmtDate(item.created_at)}</p>
        {item.created_at != item.updated_at && <p>updated {fmtDate(item.updated_at)}</p>}
      </div>
      {item.tags && item.tags.length > 0 && (
        <p className={`tags ` + className}>[{item.tags.join('] [')}]</p>
      )}
      {!locked && item.summary && <p className={`summary ` + className}>{item.summary}</p>}
      {!locked && scores.length > 0 && (
        <div className="scores">
          {scores.map((s, i) => (
            <div className="score" key={i}>
              <div className="score-name">{s.name}</div>
              <div className="score-value">
                {s.value}
                {s.max &&
                  <span className="score-max">
                    <span className="sep">/</span>{s.max}
                  </span>}
              </div>
            </div>
          ))}
        </div>
      )}
      {!locked && (
        <>
          <p className="dates">Words: {words ?? 0}</p>
          <p className="dates">Estimated reading: ~{readMin ?? 0} minutes (120wpm)</p>
          <ArticleHeadingMap contentKey={locale} />
        </>
      )}
    </div>
  )
}
