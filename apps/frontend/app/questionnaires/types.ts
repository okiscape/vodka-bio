export type QuestionnaireKind = 'survey' | 'test'

export type QuestionFormat = 'radio' | 'checkbox' | 'slider' | 'text'

export interface QnsOutcome {
  id: string
  title: string
  description: string
  image?: string | null
  radar?: Record<string, number>
}

export interface QnsOption {
  id: string
  label: string
  weights?: Record<string, number>
}

export interface QnsStepLabel {
  from: number
  to: number
  label: string
  weights?: Record<string, number>
}

export interface QnsQuestion {
  id: string
  prompt: string
  format: QuestionFormat
  options?: QnsOption[]
  min?: number
  max?: number
  leftLabel?: string
  rightLabel?: string
  stepLabels?: QnsStepLabel[]
  placeholder?: string
}

export interface QnsDefinition {
  outcomes?: QnsOutcome[]
  questions: QnsQuestion[]
}

export interface QuestionnaireAccessField {
  id: string
  hint: string
  case_sensitive: boolean
}

export interface QuestionnaireItem {
  id: number
  title: string
  kind: QuestionnaireKind
  banner: string | null
  summary: string | null
  definition?: QnsDefinition
  tags?: string[]
  question_count?: number
  outcome_count?: number
  est_minutes?: number
  created_at: string
  updated_at: string
  private?: boolean
  access?: QuestionnaireAccessField[]
}

export type AnswerValue = string | number | string[]

export type AnswersMap = Record<string, AnswerValue>