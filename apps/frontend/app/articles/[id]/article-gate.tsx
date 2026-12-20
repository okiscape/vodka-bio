'use client'

import { FormEvent, useState } from 'react'
import { resolveArticleBody } from '../content-doc'
import { ArticleAccessField, ArticleItem } from '../types'
import ArticleMarkdown from '@/lib/articleMarkdown/ArticleMarkdown'
import ArticleMeta from './article-meta'

export default function ArticleGate({
  apiBaseUrl,
  articleId,
  fields,
  loc,
  className,
  preview,
}: {
  apiBaseUrl: string
  articleId: string
  fields: ArticleAccessField[]
  loc?: string
  className: string
  preview: ArticleItem
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [item, setItem] = useState<ArticleItem | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locale, setLocale] = useState(loc ?? '')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const r = await fetch(`${apiBaseUrl}/articles/${articleId}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ answers }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(data.message || 'wrong data')
        return
      }
      const next = data.item as ArticleItem
      setItem(next)
      const resolved = resolveArticleBody(next, locale || loc)
      setLocale(resolved.locale)
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  if (!item) {
    return (
      <>
        <form className="article-gate" onSubmit={submit} autoComplete="off">
          <img src="/private-article-banner.gif" className="banner" alt="" />
          <p className="title">this article is private</p>
          <p className="sub">enter data to access it</p>
          {fields.map((f) => (
            <label key={f.id} className="field">
              <input
                type="password"
                name={f.id}
                placeholder={f.hint || 'password'}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                value={answers[f.id] ?? ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [f.id]: e.target.value }))}
              />
            </label>
          ))}
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={busy}>
            unlock
          </button>
        </form>
        <ArticleMeta item={preview} locale="" className={className} locked />
      </>
    )
  }

  const { body } = resolveArticleBody(item, locale)
  const words = body
    ? body.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length
    : 0
  const readMin = words > 0 ? Math.max(1, Math.ceil(words / 120)) : 0

  function changeLocale(next: string) {
    setLocale(next)
    const u = new URL(window.location.href)
    u.searchParams.set('loc', next)
    window.history.replaceState(null, '', u)
  }

  return (
    <>
      {body && (
        <ArticleMarkdown source={body} className={`content ${className}`} />
      )}
      <ArticleMeta
        item={item}
        locale={locale}
        className={className}
        words={words}
        readMin={readMin}
        onLocaleChange={changeLocale}
      />
    </>
  )
}
