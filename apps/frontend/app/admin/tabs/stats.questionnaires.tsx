'use client'

import { useEffect, useState } from 'react'
import RadarDiagram from '@/app/components/radar/RadarDiagram'
import {
  AnswerValue,
  AnswersMap,
  QnsDefinition,
  QnsQuestion,
  QuestionnaireItem,
  QuestionnaireKind,
} from '@/app/questionnaires/types'
import './editing.articles.css'
import './editing.questionnaires.css'

type StatsSubmission = {
  id: number
  nickname?: string | null
  answers: AnswersMap
  outcome_id?: string | null
  share_token?: string
  created_at: string
  updated_at: string
}

type StatsPayload = {
  stats: {
    completions: number
    outcome_wins?: Record<string, number>
  }
  community_averages: Record<string, number>
  item: QuestionnaireItem
  completions: StatsSubmission[]
}

type DraftMeta = {
  title: string
  summary: string
  banner: string | null
  kind: QuestionnaireKind
}

function optionLabel(q: QnsQuestion, id: string) {
  return q.options?.find((o) => o.id === id)?.label || id
}

function topAnswers(q: QnsQuestion, submissions: StatsSubmission[]) {
  const counts = new Map<string, number>()
  for (const s of submissions) {
    const v = s.answers?.[q.id]
    if (v === undefined || v === null || v === '') continue
    if (q.format === 'radio') {
      const k = String(v)
      counts.set(k, (counts.get(k) ?? 0) + 1)
    } else if (q.format === 'checkbox' && Array.isArray(v)) {
      for (const id of v) {
        const k = String(id)
        counts.set(k, (counts.get(k) ?? 0) + 1)
      }
    } else if (q.format === 'slider') {
      const k = String(v)
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([key, n]) => ({
      label: q.format === 'slider' ? key : optionLabel(q, key),
      n,
    }))
}

function formatAnswer(q: QnsQuestion, v: AnswerValue | undefined) {
  if (v === undefined || v === null || v === '') return '—'
  if (q.format === 'text' || q.format === 'slider') return String(v)
  if (q.format === 'checkbox' && Array.isArray(v)) {
    const labels = v.map((id) => optionLabel(q, String(id))).filter(Boolean)
    return labels.length ? labels.join(', ') : '—'
  }
  return optionLabel(q, String(v))
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function QuestionnairesStats({
  apiBaseUrl,
  headers,
  itemId,
  draft,
  detailTab,
  onDetailTabChange,
  onCancel,
}: {
  apiBaseUrl: string
  headers: () => Record<string, string>
  itemId: number
  draft: DraftMeta
  detailTab: 'edit' | 'stats'
  onDetailTabChange: (tab: 'edit' | 'stats') => void
  onCancel: () => void
}) {
  const [data, setData] = useState<StatsPayload | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Record<number, boolean>>({})
  const [copied, setCopied] = useState<number | null>(null)

  useEffect(() => {
    fetch(`${apiBaseUrl}/questionnaires/${itemId}/stats`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setErr('failed to load stats'))
  }, [apiBaseUrl, itemId, headers])

  async function removeCompletion(s: StatsSubmission) {
    if (!confirm(`delete completion #${s.id}?`)) return
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${itemId}/submissions/${s.id}`, {
        method: 'DELETE',
        headers: headers(),
      })
      if (!r.ok) throw new Error('delete failed')
      const next = await fetch(`${apiBaseUrl}/questionnaires/${itemId}/stats`, { headers: headers() })
      if (!next.ok) throw new Error('failed to load stats')
      setData(await next.json())
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'delete failed')
    }
  }

  const def = data?.item.definition as QnsDefinition | undefined
  const axes = def?.outcomes?.map((o) => o.id) ?? []
  const axisLabels = Object.fromEntries((def?.outcomes ?? []).map((o) => [o.id, o.title]))
  const kind = data?.item.kind ?? draft.kind
  const submissions = data?.completions ?? []
  const scoredQs = (def?.questions ?? []).filter((q) => q.format !== 'text')

  return (
    <div className="article-editor-page qns-editor-page">
      <p className="heading">{kind} statistics</p>

      <div className="article-editor">
        <div className="content stats">
          {err && <p className="text-xs opacity-50">{err}</p>}
          {!data && !err && <p className="text-sm opacity-40">loading...</p>}
          {data && (
            <>
              <p className="text-sm opacity-60">completions: {data.stats.completions}</p>
              {kind === 'test' && data.stats.outcome_wins && (
                <ul className="text-sm opacity-70">
                  {Object.entries(data.stats.outcome_wins).map(([id, n]) => (
                    <li key={id}>
                      {axisLabels[id] ?? id}: {n} wins
                    </li>
                  ))}
                </ul>
              )}
              {kind === 'test' && axes.length >= 2 && (
                <RadarDiagram
                  axes={axes}
                  axisLabels={axisLabels}
                  series={[{ label: 'community average', values: data.community_averages }]}
                />
              )}

              {scoredQs.length > 0 && (
                <section className="section">
                  <p className="title">frequent answers</p>
                  {scoredQs.map((q) => {
                    const top = topAnswers(q, submissions)
                    return (
                      <div key={q.id} className="q">
                        <p className="prompt">{q.prompt || q.id}</p>
                        {top.length === 0 ? (
                          <p className="empty">no answers yet</p>
                        ) : (
                          <ol>
                            {top.map((row, i) => (
                              <li key={`${row.label}-${i}`}>
                                <span className="n">{row.n}</span>
                                <span>{row.label}</span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )
                  })}
                </section>
              )}

              <section className="section">
                <p className="title">completions</p>
                {submissions.length === 0 ? (
                  <p className="empty">no completions yet</p>
                ) : (
                  <div className="list">
                    {submissions.map((s) => {
                      const expanded = !!open[s.id]
                      return (
                        <div key={s.id} className={`item${expanded ? ' open' : ''}`}>
                          <div className="head">
                            <p className="who">
                              {s.nickname?.trim() || 'anonymous'}
                              <span className="when">
                                {fmtDate(s.created_at)}
                                {s.outcome_id && axisLabels[s.outcome_id]
                                  ? ` · ${axisLabels[s.outcome_id]}`
                                  : ''}
                              </span>
                            </p>
                            <div className="actions">
                              {kind === 'test' && s.share_token && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const url = `${window.location.origin}/questionnaires/${itemId}/results/${s.share_token}`
                                    try {
                                      await navigator.clipboard.writeText(url)
                                      setCopied(s.id)
                                      setTimeout(() => setCopied(null), 2000)
                                    } catch {
                                      setCopied(null)
                                    }
                                  }}
                                >
                                  {copied === s.id ? 'copied' : 'copy link'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setOpen((prev) => ({ ...prev, [s.id]: !prev[s.id] }))}
                              >
                                {expanded ? 'shrink' : 'unshrink'}
                              </button>
                              <button type="button" onClick={() => removeCompletion(s)}>
                                delete
                              </button>
                            </div>
                          </div>
                          {expanded && (
                            <div className="answers">
                              {(def?.questions ?? []).map((q) => (
                                <p key={q.id}>
                                  <span className="q">{q.prompt || q.id}</span>
                                  <span className="a">{formatAnswer(q, s.answers?.[q.id])}</span>
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <div className="meta">
          <div className="kind-row">
            <span>questionnaire type</span>
            <span className="opacity-70">{kind}</span>
          </div>

          {draft.banner && <img src={draft.banner} className="banner" alt="" />}
          <p className="title">{draft.title || '—'}</p>
          {draft.summary && <p className="field muted">{draft.summary}</p>}

          <div className="meta-links">
            <button
              type="button"
              className={detailTab === 'edit' ? 'active' : ''}
              onClick={() => onDetailTabChange('edit')}
            >
              edit
            </button>
            <button
              type="button"
              className={detailTab === 'stats' ? 'active' : ''}
              onClick={() => onDetailTabChange('stats')}
            >
              statistics
            </button>
          </div>
        </div>
      </div>

      <div className="article-editor-actions">
        <button type="button" className="text-sm opacity-40 hover:opacity-100" onClick={onCancel}>
          back to list
        </button>
      </div>
    </div>
  )
}
