'use client'

import { QuestionnaireItem } from '@/app/questionnaires/types'
import './editing.questionnaires.css'

export default function QuestionnairesAdminList({
  items,
  onNew,
  onEdit,
  onStats,
  onRemove,
}: {
  items: QuestionnaireItem[]
  onNew: () => void
  onEdit: (item: QuestionnaireItem) => void
  onStats: (item: QuestionnaireItem) => void
  onRemove: (id: number) => void
}) {
  return (
    <div className="qns-editor-page">
      <button onClick={onNew} className="text-sm self-start opacity-60 hover:opacity-100">
        + new questionnaire
      </button>
      <div className="admin-grid-list">
        {items.map((item) => (
          <div key={item.id} className="flex flex-col gap-2">
            {item.banner && <img src={item.banner} className="w-full h-24 object-cover" alt="" />}
            <p className="title">{item.title}</p>
            {item.summary && <p className="text-xs opacity-60">{item.summary}</p>}
            <p className="text-xs opacity-40">
              {item.kind} · {item.question_count ?? 0} questions
              {item.kind === 'test' && ` · ${item.outcome_count ?? 0} outcomes`}
            </p>
            <div className="flex gap-2 mt-1 flex-wrap">
              <button type="button" className="text-xs" onClick={() => onEdit(item)}>
                edit
              </button>
              <button type="button" className="text-xs" onClick={() => onStats(item)}>
                statistics
              </button>
              <button
                type="button"
                className="text-xs opacity-40 hover:opacity-100"
                onClick={() => onRemove(item.id)}
              >
                delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
