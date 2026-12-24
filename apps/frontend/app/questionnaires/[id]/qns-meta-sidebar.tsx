'use client'

import { QuestionnaireItem } from '../types'
import { isRecent } from '../funcs'
import './results.css'

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function QnsMetaSidebar({
  item,
  className = '',
  completed,
  hideEst,
}: {
  item: QuestionnaireItem
  className?: string
  completed?: string
  hideEst?: boolean
}) {
  const kindLabel = item.kind === 'test' ? 'test' : 'survey'
  const qCount = item.question_count ?? item.definition?.questions.length ?? 0
  const est = hideEst ? null : item.est_minutes

  return (
    <aside className={`qns-sidebar meta ${className}`.trim()}>
      {item.banner && <img src={item.banner} alt={item.title} className="banner" />}
      <div className="title-row">
        <p className="title">{item.title}</p>
        {isRecent(item.updated_at) && <p className="recent">recent updated</p>}
      </div>
      {item.summary && <p className="summary">{item.summary}</p>}
      <dl className="meta-grid">
        <dt>type</dt>
        <dd>{kindLabel}</dd>
        <dt>questions</dt>
        <dd>{completed ?? qCount}</dd>
        {est != null && est > 0 && (
          <>
            <dt>est. time</dt>
            <dd>~{est} min</dd>
          </>
        )}
        <dt>updated</dt>
        <dd>{fmtDate(item.updated_at)}</dd>
        {item.tags && item.tags.length > 0 && (
          <>
            <dt>tags</dt>
            <dd>[{item.tags.join('] [')}]</dd>
          </>
        )}
      </dl>
    </aside>
  )
}
