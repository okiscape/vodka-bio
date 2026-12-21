'use client'

import { Montserrat } from 'next/font/google'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { QuestionnaireItem } from './types'

const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

const PAGE_SIZE = 9

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function isRecent(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return now.getTime() - d.getTime() < 3 * 24 * 60 * 60 * 1000
}

function fmtReading(seconds?: number) {
  if (!seconds) return null
  const m = Math.max(1, Math.round(seconds / 60))
  return `~${m} min`
}

export default function QuestionnairesList({ apiBaseUrl }: { apiBaseUrl: string }) {
  const [apiAlive, setApiAlive] = useState<boolean | null>(null)
  const [tagFilters, setTagFilters] = useState<string[]>([])
  const [excludedTags, setExcludedTags] = useState<string[]>([])
  const [localeFilters, setLocaleFilters] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [allTags, setAllTags] = useState<string[]>([])
  const [allLocales, setAllLocales] = useState<string[]>([])
  const [fetchedQns, setFetchedQns] = useState<QuestionnaireItem[] | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const loadMoreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!apiBaseUrl) {
      setApiAlive(false)
      return
    }
    fetch(`${apiBaseUrl}/articles?short`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: { items?: QuestionnaireItem[] }) => {
        const dataItems = data.items ?? []
        setApiAlive(true)
        setFetchedQns(dataItems)
        setAllTags(Array.from(new Set(dataItems.flatMap((r) => r.tags || []))))
        setAllLocales(
          Array.from(new Set(dataItems.flatMap((r) => r.available_locales || []))).sort(),
        )
      })
      .catch(() => setApiAlive(false))
  }, [apiBaseUrl])

  const filtered = useMemo(() => {
    if (!fetchedQns) return []
    const q = search.trim().toLowerCase()
    return fetchedQns.filter((item) => {
      if (tagFilters.length > 0 && !tagFilters.every((t) => item.tags?.includes(t))) return false
      if (excludedTags.length > 0 && excludedTags.some((t) => item.tags?.includes(t))) return false
      if (
        localeFilters.length > 0 &&
        !localeFilters.every((l) => item.available_locales?.includes(l))
      ) {
        return false
      }
      if (!q) return true
      const hay = `${item.title} ${item.summary ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [fetchedQns, tagFilters, excludedTags, localeFilters, search])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [tagFilters, excludedTags, localeFilters, search])

  const visible = filtered.slice(0, visibleCount)
  const hasMore = visibleCount < filtered.length

  useEffect(() => {
    const el = loadMoreRef.current
    if (!el || !hasMore) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((n) => Math.min(n + PAGE_SIZE, filtered.length))
        }
      },
      { rootMargin: '400px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [hasMore, filtered.length])

  function toggleTagFilter(tag: string) {
    setExcludedTags((prev) => prev.filter((t) => t !== tag))
    setTagFilters((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    )
  }

  function toggleExcludeTag(tag: string) {
    setTagFilters((prev) => prev.filter((t) => t !== tag))
    setExcludedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    )
  }

  function toggleLocaleFilter(locale: string) {
    setLocaleFilters((prev) =>
      prev.includes(locale) ? prev.filter((l) => l !== locale) : [...prev, locale],
    )
  }

  if (apiAlive === false) {
    return <p className="qns-error">questionnaires unavailable rn</p>
  }

  if (apiAlive === null || fetchedQns === null) {
    return <p className="qns-empty opacity-50">loading...</p>
  }

  return (
    <div className="qns-page">
      <div className="heading">
        <p>questionnaires!</p>
        <p className="subtitle">here you can give me your opinion for me to understanding<br/>& pass some funny tests!</p>
      </div>

      <div className="content">
        <aside className="filters">
          <input
            placeholder="search..."
            className="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="filter">
            <p>Tags:</p>
            <div className="tags">
              {allTags.map((tag) => (
                <div
                  key={tag}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleTagFilter(tag)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    toggleExcludeTag(tag)
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && toggleTagFilter(tag)}
                  className={`tag ${tagFilters.includes(tag) ? 'active' : ''} ${excludedTags.includes(tag) ? 'excluded' : ''}`}
                >
                  {tag}
                </div>
              ))}
            </div>
          </div>
          <div className="filter">
            <p>Locales:</p>
            <div className="tags">
              {allLocales.map((locale) => (
                <div
                  key={locale}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleLocaleFilter(locale)}
                  onKeyDown={(e) => e.key === 'Enter' && toggleLocaleFilter(locale)}
                  className={`tag ${localeFilters.includes(locale) ? 'active' : ''}`}
                >
                  {locale}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {filtered.length === 0 ? (
          <p className="qns-empty">no questionnaires match</p>
        ) : (
          <div className="qns-main">
            <div className="qns-grid">
              {visible.map((item) => (
                <Link key={item.id} href={`/qns/${item.id}`} className="qns-card">
                  {item.banner && (
                    <img src={item.banner} alt={item.title} className="banner" />
                  )}
                  <div className="body">
                    <div className="header">
                      <h2 className="title">{item.title}</h2>
                      {isRecent(item.updated_at) && (
                        <span className="recent">recent updated</span>
                      )}
                    </div>
                    {item.summary && (
                      <p className={`summary ${montserrat.className}`}>{item.summary}</p>
                    )}
                    {item.tags && item.tags.length > 0 && (
                      <p className={`summary ${montserrat.className}`}>
                        [{item.tags.join('] [')}]
                      </p>
                    )}
                    <div className="footer">
                      <span>{fmtDate(item.created_at)}</span>
                      {fmtReading(item.reading_time_seconds) && (
                        <span>{fmtReading(item.reading_time_seconds)}</span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            {hasMore && <div ref={loadMoreRef} className="qns-load-more" aria-hidden />}
          </div>
        )}
      </div>
    </div>
  )
}
