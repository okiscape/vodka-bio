export interface Score {
  name: string
  value: number
  max?: number
}

export interface QuestionnaireContentDoc {
  default: string
  locales: Record<string, string>
}

export interface QuestionnaireAccessField {
  id: string
  hint: string
  case_sensitive: boolean
}

export interface QuestionnaireItem {
  id: number
  title: string
  scores: Score[]
  banner: string | null
	summary: string | null
  content?: QuestionnaireContentDoc | string
  available_locales?: string[]
  default_locale?: string
  created_at: string
	updated_at: string
  tags?: string[]
  word_count?: number
  reading_time_seconds?: number
  private?: boolean
  access?: QuestionnaireAccessField[]
}
