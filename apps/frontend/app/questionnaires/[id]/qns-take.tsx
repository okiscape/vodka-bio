'use client'

import { FormEvent, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import QnsCheckbox from '@/app/components/forms/Checkbox'
import QnsInput from '@/app/components/forms/Input'
import QnsRadio from '@/app/components/forms/Radio'
import QnsSlider from '@/app/components/forms/Slider'
import { AnswersMap, QnsDefinition, QnsQuestion, QuestionnaireItem } from '../types'
import QnsMetaSidebar from './qns-meta-sidebar'

function defaultAnswer(q: QnsQuestion): AnswersMap[string] {
  if (q.format === 'checkbox') return []
  if (q.format === 'slider') return q.min ?? 0
  return ''
}

export default function QnsTake({
  apiBaseUrl,
  item,
}: {
  apiBaseUrl: string
  item: QuestionnaireItem
}) {
  const router = useRouter()
  const def: QnsDefinition = item.definition ?? { questions: [] }
  const [answers, setAnswers] = useState<AnswersMap>(() => {
    const init: AnswersMap = {}
    for (const q of def.questions) {
      init[q.id] = defaultAnswer(q)
    }
    return init
  })
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const canSubmit = useMemo(() => {
    for (const q of def.questions) {
      const v = answers[q.id]
      if (q.format === 'text') continue
      if (q.format === 'radio' && (!v || v === '')) return false
      if (q.format === 'checkbox' && (!Array.isArray(v) || v.length === 0)) return false
      if (q.format === 'slider' && (v === '' || v === undefined)) return false
    }
    return true
  }, [answers, def.questions])

  function setAnswer(id: string, value: AnswersMap[string]) {
    setAnswers((prev) => ({ ...prev, [id]: value }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit || busy) return
    setError('')
    setBusy(true)
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${item.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers,
          nickname: nickname.trim() || undefined,
        }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.message || 'submit failed')
      if (item.kind === 'test' && data.token) {
        router.push(`/questionnaires/${item.id}/results/${data.token}`)
        return
      }
      router.push(`/questionnaires/${item.id}/thanks`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'submit failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="qns-take-layout" onSubmit={submit}>
      <button type="submit" hidden disabled={!canSubmit || busy} aria-hidden />
      <div className="qns-take-main">
        {def.questions.map((q, idx) => (
          <section key={q.id} className="qns-question">
            <div className="qns-question-head">
              <h2>
                {idx + 1}. {q.prompt}
              </h2>
              <p className="qns-question-type"
                title={
                  q.format == "radio" ? "pick only one option" :
                  q.format == "checkbox" ? "pick one or more options" :
                  q.format == "slider" ? "move slider" :
                  "enter the answer"
                }
              >{q.format}</p>
            </div>
            <div className="body">
            {q.format === 'radio' && q.options && (
              <QnsRadio
                name={q.id}
                value={String(answers[q.id] ?? '')}
                options={q.options}
                onChange={(id) => setAnswer(q.id, id)}
              />
            )}
            {q.format === 'checkbox' && q.options && (
              <QnsCheckbox
                value={Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : []}
                options={q.options}
                onChange={(ids) => setAnswer(q.id, ids)}
              />
            )}
            {q.format === 'slider' && (
              <QnsSlider
                min={q.min ?? 0}
                max={q.max ?? 5}
                leftLabel={q.leftLabel}
                rightLabel={q.rightLabel}
                value={Number(answers[q.id] ?? q.min ?? 0)}
                onChange={(n) => setAnswer(q.id, n)}
              />
            )}
            {q.format === 'text' && (
              <QnsInput
                multiline
                value={String(answers[q.id] ?? '')}
                placeholder={q.placeholder ?? ''}
                onChange={(v) => setAnswer(q.id, v)}
              />
            )}
            </div>
          </section>
        ))}
        <div className="qns-finish">
          <label className="nickname-label">
            nickname (optional, 20 chars)
          </label>
          <QnsInput value={nickname} maxLength={20} onChange={setNickname} placeholder="anon" />
          <button type="submit" className="qns-submit" disabled={!canSubmit || busy}>
            {item.kind === 'test' ? 'finish & see results!' : 'submit answers'}
          </button>
          {error && <p className="qns-form-error">{error}</p>}
        </div>
      </div>
      <QnsMetaSidebar item={item} />
    </form>
  )
}
