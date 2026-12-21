'use client'

import { FormEvent, useState } from 'react'
import { resolveQnsBody } from '../content-doc'
import { QuestionnaireAccessField, QuestionnaireItem } from '../types'
import ArticleMarkdown from '@/lib/articleMarkdown/ArticleMarkdown'
import QnsMeta from './qns-meta'

export default function QnsGate({
  apiBaseUrl,
  qnsId,
  fields,
  loc,
  className,
  preview,
}: {
  apiBaseUrl: string
  qnsId: string
  fields: QuestionnaireAccessField[]
  loc?: string
  className: string
  preview: QuestionnaireItem
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [item, setItem] = useState<QuestionnaireItem | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locale, setLocale] = useState(loc ?? '')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const r = await fetch(`${apiBaseUrl}/articles/${qnsId}/unlock`, {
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
      const next = data.item as QuestionnaireItem
      setItem(next)
      const resolved = resolveQnsBody(next, locale || loc)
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
        <form className="qns-gate" onSubmit={submit} autoComplete="off">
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
        <QnsMeta item={preview} locale="" className={className} locked />
      </>
    )
  }

  const { body } = resolveQnsBody(item, locale)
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
      <QnsMeta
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
