'use client'

import { FormEvent, useState } from 'react'
import { Montserrat } from 'next/font/google'
import { QuestionnaireAccessField, QuestionnaireItem } from '../types'
import QnsMetaSidebar from './qns-meta-sidebar'
import QnsTake from './qns-take'

const montserrat = Montserrat({ weight: '400', subsets: ['latin'] })

export default function QnsGate({
  apiBaseUrl,
  qnsId,
  fields,
  preview,
}: {
  apiBaseUrl: string
  qnsId: string
  fields: QuestionnaireAccessField[]
  preview: QuestionnaireItem
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [item, setItem] = useState<QuestionnaireItem | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${qnsId}/unlock`, {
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
      setItem(data.item as QuestionnaireItem)
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  if (item?.definition) {
    return <QnsTake apiBaseUrl={apiBaseUrl} item={item} />
  }

  return (
  <div className="qns-gate-layout">
    <form className="qns-gate" onSubmit={submit} autoComplete="off">
      <img src="/private-article-banner.gif" className="banner" alt="" />
      <p className="title">this questionnaire is private</p>
      <p className="sub">enter data to access it</p>
      {fields.map((f) => (
        <label key={f.id} className="field">
          <input
            type="password"
            name={f.id}
            placeholder={f.hint || 'password'}
            autoComplete="off"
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
    <QnsMetaSidebar item={preview} className={montserrat.className} />
  </div>
  )
}