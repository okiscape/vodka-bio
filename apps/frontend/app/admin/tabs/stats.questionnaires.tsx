'use client'

import { useEffect, useState } from 'react'
import RadarDiagram from '@/app/components/radar/RadarDiagram'
import { QnsDefinition, QuestionnaireItem } from '@/app/questionnaires/types'

type StatsPayload = {
  stats: {
    completions: number
    outcome_wins?: Record<string, number>
    questions?: Record<string, unknown>
  }
  community_averages: Record<string, number>
  item: QuestionnaireItem
}

export default function QuestionnairesStats({
  apiBaseUrl,
  headers,
  item,
  onBack,
}: {
  apiBaseUrl: string
  headers: () => Record<string, string>
  item: QuestionnaireItem
  onBack: () => void
}) {
  const [data, setData] = useState<StatsPayload | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    fetch(`${apiBaseUrl}/questionnaires/${item.id}/stats`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setErr('failed to load stats'))
  }, [apiBaseUrl, item.id, headers])

  const def = (data?.item.definition ?? item.definition) as QnsDefinition | undefined
  const axes = def?.outcomes?.map((o) => o.id) ?? []
  const axisLabels = Object.fromEntries((def?.outcomes ?? []).map((o) => [o.id, o.title]))

  return (
    <div className="flex flex-col gap-4 w-full max-w-3xl">
      <button type="button" className="text-xs self-start opacity-40" onClick={onBack}>
        ← back to list
      </button>
      <p className="text-lg">{item.kind} statistics — {item.title}</p>
      {err && <p className="text-sm opacity-50">{err}</p>}
      {!data && !err && <p className="text-sm opacity-40">loading...</p>}
      {data && (
        <>
          <p className="text-sm opacity-60">completions: {data.stats.completions}</p>
          {item.kind === 'test' && data.stats.outcome_wins && (
            <ul className="text-sm opacity-70">
              {Object.entries(data.stats.outcome_wins).map(([id, n]) => (
                <li key={id}>
                  {axisLabels[id] ?? id}: {n} wins
                </li>
              ))}
            </ul>
          )}
          {item.kind === 'test' && axes.length >= 2 && (
            <RadarDiagram
              axes={axes}
              axisLabels={axisLabels}
              series={[
                { label: 'community average', values: data.community_averages },
              ]}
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
  )
}