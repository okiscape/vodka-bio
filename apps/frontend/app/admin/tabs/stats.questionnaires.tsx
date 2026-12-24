'use client'

import { useEffect, useState } from 'react'
import RadarDiagram from '@/app/components/radar/RadarDiagram'
import {
  QnsDefinition,
  QuestionnaireItem,
  QuestionnaireKind,
} from '@/app/questionnaires/types'
import './editing.articles.css'
import './editing.questionnaires.css'

type StatsPayload = {
  stats: {
    completions: number
    outcome_wins?: Record<string, number>
    questions?: Record<string, unknown>
  }
  community_averages: Record<string, number>
  item: QuestionnaireItem
}

type DraftMeta = {
  title: string
  summary: string
  banner: string | null
  kind: QuestionnaireKind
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

  useEffect(() => {
    fetch(`${apiBaseUrl}/questionnaires/${itemId}/stats`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setErr('failed to load stats'))
  }, [apiBaseUrl, itemId, headers])

  const def = data?.item.definition as QnsDefinition | undefined
  const axes = def?.outcomes?.map((o) => o.id) ?? []
  const axisLabels = Object.fromEntries((def?.outcomes ?? []).map((o) => [o.id, o.title]))
  const kind = data?.item.kind ?? draft.kind

  return (
    <div className="article-editor-page qns-editor-page">
      <p className="heading">{kind} statistics</p>

      <div className="article-editor">
        <div className="content qns-stats-content">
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
              {def?.questions.map((q) => {
                const raw = data.stats.questions?.[q.id]
                if (!raw) return null
                return (
                  <div key={q.id} className="text-xs opacity-60">
                    <p className="font-bold opacity-80">{q.prompt}</p>
                    <pre className="whitespace-pre-wrap font-mono">{JSON.stringify(raw, null, 2)}</pre>
                  </div>
                )
              })}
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