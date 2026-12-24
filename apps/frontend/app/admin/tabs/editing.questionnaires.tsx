'use client'

import { useState } from 'react'
import {
  QnsDefinition,
  QnsOption,
  QnsOutcome,
  QnsQuestion,
  QnsStepLabel,
  QuestionFormat,
  QuestionnaireAccessField,
  QuestionnaireKind,
} from '@/app/questionnaires/types'
import './editing.articles.css'
import './editing.questionnaires.css'

function newId() {
  return Math.random().toString(36).slice(2, 10)
}

function emptyOutcome(): QnsOutcome {
  return { id: newId(), title: '', description: '', image: null }
}

function emptyQuestion(): QnsQuestion {
  return {
    id: newId(),
    prompt: '',
    format: 'radio',
    options: [{ id: newId(), label: '', weights: {} }],
  }
}

function ensureOutcomes(def: QnsDefinition): QnsOutcome[] {
  return def.outcomes?.length ? def.outcomes.map((o) => ({ ...o, image: o.image ?? null })) : []
}

function ensureQuestions(def: QnsDefinition): QnsQuestion[] {
  return (def.questions ?? []).map((q) => ({
    ...q,
    options: q.options?.map((o) => ({ ...o, weights: { ...o.weights } })),
    stepLabels: q.stepLabels?.map((s) => ({ ...s, weights: { ...s.weights } })),
  }))
}

function parseWeight(raw: string): number {
  const t = raw.trim()
  if (t === '' || t === '-') return 0
  const n = parseInt(t, 10)
  return Number.isFinite(n) ? n : 0
}

function weightDisplay(w: Record<string, number> | undefined, outcomeId: string): string {
  const v = w?.[outcomeId]
  return v === undefined || v === 0 ? '' : String(v)
}

function OutcomeWeightTable({
  rowLabel,
  rows,
  outcomes,
  getWeights,
  onWeight,
}: {
  rowLabel: string
  rows: { id: string; label: string }[]
  outcomes: QnsOutcome[]
  getWeights: (rowId: string) => Record<string, number> | undefined
  onWeight: (rowId: string, outcomeId: string, raw: string) => void
}) {
  if (!outcomes.length || !rows.length) return null
  return (
    <div className="qns-weight-table-wrap">
      <table className="qns-weight-table">
        <thead>
          <tr>
            <th>{rowLabel}</th>
            {outcomes.map((o) => (
              <th key={o.id}>{o.title || o.id.slice(0, 6)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="option-label">{row.label || '—'}</td>
              {outcomes.map((o) => (
                <td key={o.id}>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={weightDisplay(getWeights(row.id), o.id)}
                    placeholder="0"
                    onChange={(e) => onWeight(row.id, o.id, e.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function QuestionnairesForm({
  editId,
  initial,
  detailTab,
  canStats,
  onDetailTabChange,
  onSave,
  onCancel,
}: {
  editId: number | null
  initial: {
    title: string
    summary: string
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access?: QuestionnaireAccessField[]
  }
  detailTab: 'edit' | 'stats'
  canStats: boolean
  onDetailTabChange: (tab: 'edit' | 'stats') => void
  onSave: (data: {
    title: string
    summary: string | null
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access: { id: string; hint: string; case_sensitive: boolean; secrets: string[] }[]
  }) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(initial.title)
  const [summary, setSummary] = useState(initial.summary)
  const [banner, setBanner] = useState(initial.banner ?? '')
  const [tags, setTags] = useState(initial.tags?.join(' ') ?? '')
  const [kind, setKind] = useState<QuestionnaireKind>(initial.kind)
  const [outcomes, setOutcomes] = useState<QnsOutcome[]>(() =>
    ensureOutcomes(initial.definition ?? { questions: [] }),
  )
  const [questions, setQuestions] = useState<QnsQuestion[]>(() =>
    ensureQuestions(initial.definition ?? { questions: [] }),
  )
  const [access, setAccess] = useState<(QuestionnaireAccessField & { secrets: string })[]>(
    (initial.access ?? []).map((f) => ({ ...f, secrets: '' })),
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const isTest = kind === 'test'

  function addOutcome() {
    setOutcomes([...outcomes, emptyOutcome()])
  }

  function updateOutcome(i: number, patch: Partial<QnsOutcome>) {
    const next = [...outcomes]
    next[i] = { ...next[i], ...patch }
    setOutcomes(next)
  }

  function removeOutcome(i: number) {
    setOutcomes(outcomes.filter((_, idx) => idx !== i))
  }

  function addQuestion() {
    setQuestions([...questions, emptyQuestion()])
  }

  function updateQuestion(i: number, patch: Partial<QnsQuestion>) {
    const next = [...questions]
    next[i] = { ...next[i], ...patch }
    setQuestions(next)
  }

  function removeQuestion(i: number) {
    setQuestions(questions.filter((_, idx) => idx !== i))
  }

  function setQuestionFormat(i: number, format: QuestionFormat) {
    const q = questions[i]
    const patch: Partial<QnsQuestion> = { format }
    if (format === 'radio' || format === 'checkbox') {
      patch.options = q.options?.length
        ? q.options
        : [{ id: newId(), label: '', weights: {} }]
    }
    if (format === 'slider') {
      patch.min = q.min ?? 0
      patch.max = q.max ?? 5
      patch.leftLabel = q.leftLabel ?? ''
      patch.rightLabel = q.rightLabel ?? ''
      patch.stepLabels = q.stepLabels?.length
        ? q.stepLabels
        : [{ from: 0, to: 5, label: '', weights: {} }]
    }
    if (format === 'text') {
      patch.placeholder = q.placeholder ?? ''
    }
    updateQuestion(i, patch)
  }

  function addOption(qi: number) {
    const q = questions[qi]
    const opts = [...(q.options ?? []), { id: newId(), label: '', weights: {} }]
    updateQuestion(qi, { options: opts })
  }

  function updateOption(qi: number, oi: number, patch: Partial<QnsOption>) {
    const q = questions[qi]
    const opts = [...(q.options ?? [])]
    opts[oi] = { ...opts[oi], ...patch }
    updateQuestion(qi, { options: opts })
  }

  function setOptionWeight(qi: number, optionId: string, outcomeId: string, raw: string) {
    const oi = questions[qi].options?.findIndex((o) => o.id === optionId) ?? -1
    if (oi < 0) return
    const val = parseWeight(raw)
    const w = { ...(questions[qi].options?.[oi].weights ?? {}), [outcomeId]: val }
    updateOption(qi, oi, { weights: w })
  }

  function removeOption(qi: number, oi: number) {
    const q = questions[qi]
    updateQuestion(qi, { options: (q.options ?? []).filter((_, idx) => idx !== oi) })
  }

  function addStepLabel(qi: number) {
    const q = questions[qi]
    const steps = [...(q.stepLabels ?? []), { from: 0, to: 0, label: '', weights: {} }]
    updateQuestion(qi, { stepLabels: steps })
  }

  function updateStep(qi: number, si: number, patch: Partial<QnsStepLabel>) {
    const q = questions[qi]
    const steps = [...(q.stepLabels ?? [])]
    steps[si] = { ...steps[si], ...patch }
    updateQuestion(qi, { stepLabels: steps })
  }

  function setStepWeight(qi: number, stepIndex: number, outcomeId: string, raw: string) {
    const val = parseWeight(raw)
    const w = { ...(questions[qi].stepLabels?.[stepIndex].weights ?? {}), [outcomeId]: val }
    updateStep(qi, stepIndex, { weights: w })
  }

  function removeStep(qi: number, si: number) {
    const q = questions[qi]
    updateQuestion(qi, { stepLabels: (q.stepLabels ?? []).filter((_, idx) => idx !== si) })
  }

  async function handleSave() {
    if (!title.trim()) return
    setErr('')
    const definition: QnsDefinition = {
      questions: questions.map((q) => {
        const copy = { ...q }
        if (copy.format === 'text') {
          delete copy.options
          delete copy.stepLabels
        }
        if (copy.format === 'slider') delete copy.options
        if (copy.format === 'radio' || copy.format === 'checkbox') delete copy.stepLabels
        return copy
      }),
      outcomes: isTest ? outcomes : [],
    }

    setBusy(true)
    try {
      await onSave({
        title: title.trim(),
        summary: summary.trim() || null,
        banner: banner.trim() || null,
        tags: tags.trim() ? tags.split(/\s+/).filter(Boolean) : undefined,
        kind,
        definition,
        access: access.map((f) => ({
          id: f.id,
          hint: f.hint,
          case_sensitive: f.case_sensitive,
          secrets: f.secrets.split('\n').map((s) => s.trim()).filter(Boolean),
        })),
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'save failed')
    } finally {
      setBusy(false)
    }
  }

  const formats: QuestionFormat[] = ['radio', 'slider', 'text', 'checkbox']

  return (
    <div className="article-editor-page qns-editor-page">
      <p className="heading">{editId ? `edit ${kind}` : 'new questionnaire'}</p>

      <div className="article-editor">
        <div className="content">
          {isTest && (
            <section className="qns-editor-block">
              <div className="qns-editor-block-head">
                <span className="label">outcomes (test results)</span>
                <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={addOutcome}>
                  + add outcome
                </button>
              </div>
              {outcomes.map((o, i) => (
                <div key={o.id} className="qns-outcome-card">
                  <div className="qns-outcome-body">
                    <div className="qns-outcome-preview">
                      {o.image ? <img src={o.image} alt="" /> : <div className="placeholder">1:1</div>}
                    </div>
                    <div className="qns-outcome-fields">
                      <div className='title-delete'>
                        <input
                          placeholder="result title"
                          value={o.title}
                          onChange={(e) => updateOutcome(i, { title: e.target.value })}
                        />
                        <button
                          type="button"
                          className="text-xs opacity-40 hover:opacity-100"
                          onClick={() => removeOutcome(i)}
                        >
                          delete
                        </button>
                      </div>
                      <input
                        placeholder="badge image url"
                        value={o.image ?? ''}
                        onChange={(e) => updateOutcome(i, { image: e.target.value || null })}
                      />
                      <textarea
                        placeholder="result description"
                        value={o.description}
                        onChange={(e) => updateOutcome(i, { description: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="qns-editor-block">
            <div className="qns-editor-block-head">
              <span className="label">
                {isTest ? 'questions (all types + outcome weights)' : 'questions (survey mode — no outcomes)'}
              </span>
              <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={addQuestion}>
                + add question
              </button>
            </div>

            {questions.map((q, qi) => (
              <div key={q.id} className="qns-question-card">
                <div className="card-head">
                  <span className="card-title">
                    q{qi + 1} - format:

                    <div className="qns-format-row">
                      {formats.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className={q.format === f ? 'active' : ''}
                          onClick={() => setQuestionFormat(qi, f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </span>

                  <button
                    type="button"
                    className="text-xs opacity-40 hover:opacity-100"
                    onClick={() => removeQuestion(qi)}
                  >
                    delete
                  </button>
                </div>
                <input
                  placeholder="question prompt"
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qi, { prompt: e.target.value })}
                />

                {(q.format === 'radio' || q.format === 'checkbox') && (
                  <div className="qns-options-block">
                    <div className="qns-options-row">
                      <span className="subhead">options:</span>
                      {(q.options ?? []).map((opt, oi) => (
                        <div key={opt.id} className="qns-option-chip">
                          <input
                            type="text"
                            className="qns-choice-input"
                            placeholder="option label"
                            value={opt.label}
                            onChange={(e) => updateOption(qi, oi, { label: e.target.value })}
                          />
                          <button type="button" onClick={() => removeOption(qi, oi)}>
                            ×
                          </button>
                        </div>
                      ))}
                      <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={() => addOption(qi)}>
                        + option
                      </button>
                    </div>
                    {isTest && (
                      <OutcomeWeightTable
                        rowLabel="option"
                        rows={(q.options ?? []).map((o) => ({ id: o.id, label: o.label }))}
                        outcomes={outcomes}
                        getWeights={(optionId) =>
                          (q.options ?? []).find((o) => o.id === optionId)?.weights
                        }
                        onWeight={(optionId, outcomeId, raw) =>
                          setOptionWeight(qi, optionId, outcomeId, raw)
                        }
                      />
                    )}
                  </div>
                )}

                {q.format === 'slider' && (
                  <div className="qns-slider-block">
                    <div className="qns-slider-minmax-row">
                      <label>
                        <span>min</span>
                        <input
                          type="number"
                          value={q.min ?? 0}
                          onChange={(e) => updateQuestion(qi, { min: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        <span>max</span>
                        <input
                          type="number"
                          value={q.max ?? 5}
                          onChange={(e) => updateQuestion(qi, { max: Number(e.target.value) })}
                        />
                      </label>
                      <label className="title">
                        <span>min title</span>
                        <input
                          value={q.leftLabel ?? ''}
                          onChange={(e) => updateQuestion(qi, { leftLabel: e.target.value })}
                        />
                      </label>
                      <label className="title">
                        <span>max title</span>
                        <input
                          value={q.rightLabel ?? ''}
                          onChange={(e) => updateQuestion(qi, { rightLabel: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="qns-steps-row">
                      {(q.stepLabels ?? []).map((step, si) => (
                        <div key={si} className="qns-step-row">
                          <input
                            type="number"
                            value={step.from}
                            onChange={(e) => updateStep(qi, si, { from: Number(e.target.value) })}
                          />
                          <span>–</span>
                          <input
                            type="number"
                            value={step.to}
                            onChange={(e) => updateStep(qi, si, { to: Number(e.target.value) })}
                          />
                          <button type="button" onClick={() => removeStep(qi, si)}>
                            ×
                          </button>
                        </div>
                      ))}
                      <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={() => addStepLabel(qi)}>
                        + step
                      </button>
                    </div>
                    {isTest && (
                      <OutcomeWeightTable
                        rowLabel="step"
                        rows={(q.stepLabels ?? []).map((s, idx) => ({
                          id: String(idx),
                          label: `${s.from}–${s.to}`,
                        }))}
                        outcomes={outcomes}
                        getWeights={(rowId) => q.stepLabels?.[Number(rowId)]?.weights}
                        onWeight={(rowId, outcomeId, raw) =>
                          setStepWeight(qi, Number(rowId), outcomeId, raw)
                        }
                      />
                    )}
                  </div>
                )}

                {q.format === 'text' && (
                  <>
                    <input
                      placeholder="placeholder"
                      value={q.placeholder ?? ''}
                      onChange={(e) => updateQuestion(qi, { placeholder: e.target.value })}
                    />
                    {isTest && (
                      <p className="qns-hint-line">
                        freeform text input does not affect outcome weights
                      </p>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
        </div>

        <div className="meta">
          <div className="kind-row">
            <span>questionnaire type</span>
            <button type="button" className={kind === 'test' ? 'active' : ''} onClick={() => setKind('test')}>
              test
            </button>
            <button type="button" className={kind === 'survey' ? 'active' : ''} onClick={() => setKind('survey')}>
              survey
            </button>
          </div>

          {banner && <img src={banner} className="banner" alt="" />}

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="title"
            placeholder="title"
          />

          <input
            placeholder="banner image URL"
            value={banner}
            onChange={(e) => setBanner(e.target.value)}
            className="field"
          />

          <input
            placeholder="summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="field muted"
          />

          <input
            placeholder="tags (divide by space)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="field muted"
          />

          <div className="access">
            <div className="access-head">
              <span className="text-xs opacity-40">access (private if any field has secrets)</span>
              <button
                type="button"
                onClick={() =>
                  setAccess([...access, { id: '', hint: 'password', case_sensitive: true, secrets: '' }])
                }
                className="text-xs opacity-40 hover:opacity-100"
              >
                + field
              </button>
            </div>
            {access.length === 0 && <p className="access-note">access (public)</p>}
            {access.map((f, i) => (
              <div key={i} className="access-field">
                <input
                  placeholder="hint"
                  value={f.hint}
                  onChange={(e) => {
                    const next = [...access]
                    next[i] = { ...next[i], hint: e.target.value }
                    setAccess(next)
                  }}
                  className="field"
                />
                <label className="case">
                  <input
                    type="checkbox"
                    checked={f.case_sensitive}
                    onChange={(e) => {
                      const next = [...access]
                      next[i] = { ...next[i], case_sensitive: e.target.checked }
                      setAccess(next)
                    }}
                  />
                  case sensitive
                </label>
                <textarea
                  placeholder={f.id ? 'new secrets, one per line (empty = keep)' : 'secrets, one per line'}
                  value={f.secrets}
                  onChange={(e) => {
                    const next = [...access]
                    next[i] = { ...next[i], secrets: e.target.value }
                    setAccess(next)
                  }}
                  rows={3}
                />
                <button
                  type="button"
                  onClick={() => setAccess(access.filter((_, idx) => idx !== i))}
                  className="text-xs opacity-40 hover:opacity-100"
                >
                  remove
                </button>
              </div>
            ))}
          </div>

          {canStats && (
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
          )}
        </div>
      </div>

      <div className="article-editor-actions">
        {err && <p className="text-xs opacity-50">{err}</p>}
        <button type="button" className="text-sm" disabled={busy} onClick={handleSave}>
          save changes
        </button>
        <button type="button" className="text-sm opacity-40 hover:opacity-100" onClick={onCancel}>
          cancel
        </button>
      </div>
    </div>
  )
}
