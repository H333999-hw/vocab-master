export interface Phrase {
  id: string
  text: string
  translation: string
}

export interface ExampleSentence {
  id: string
  en: string
  zh: string
  audioUrl?: string
}

export interface WordDefinition {
  pos: string
  meaning: string
  translation?: string
}

export interface WordEntry {
  id: string
  word: string
  ipaUs?: string
  ipaUk?: string
  audioUsUrl?: string
  audioUkUrl?: string
  definitions: WordDefinition[]
  phrases: Phrase[]
  examples: ExampleSentence[]
  difficulty: 'easy' | 'medium' | 'hard'
  videoId?: string
}

export type VocabStatus = 'new' | 'learning' | 'needsReview' | 'mastered'

export interface VocabItem {
  wordId: string
  status: VocabStatus
  tags: string[]
  addedAt: number
  lastReviewedAt?: number
  reviewCount: number
  customNotes?: string
}

export type TrainingMode = 'spelling' | 'meaningMatch' | 'listening' | 'fillBlank'

export interface TrainingConfig {
  mode: TrainingMode
  questionCount: number
  timeLimitSec?: number
  filters: {
    listIds?: string[]
    difficulty?: 'easy' | 'medium' | 'hard' | 'all'
    statuses?: VocabStatus[]
    source?: 'vocab' | 'all'
  }
}

export interface TrainingQuestion {
  id: string
  wordId: string
  type: TrainingMode
  prompt: string
  hint?: string
  options?: string[]
  correctAnswer: string
  userAnswer?: string
  isCorrect?: boolean
  durationMs?: number
}

export interface TrainingSession {
  id: string
  config: TrainingConfig
  questions: TrainingQuestion[]
  createdAt: number
  completedAt?: number
  accuracy?: number
  errorRate?: number
}

export interface WrongAnswer {
  id: string
  wordId: string
  questionType: TrainingMode
  sessionId: string
  createdAt: number
  userAnswer: string
  correctAnswer: string
}

export interface PronunciationRecord {
  id: string
  wordId: string
  createdAt: number
  audioBlob?: Blob
  durationSec: number
  scores: {
    accuracy: number
    fluency: number
    stress: number
    overall: number
  }
  waveformPeaks: number[]
}

export interface SearchResult {
  exact: WordEntry | null
  fuzzy: WordEntry[]
}

export type TeacherPhraseDifficulty = 'beginner' | 'intermediate' | 'advanced'
export type TeacherGrade =
  | 'grade7'
  | 'grade8'
  | 'grade9'
  | 'grade10'
  | 'grade11'
  | 'grade12'
  | 'college'

export interface TeacherPhrase {
  id: string
  en: string
  zh: string
  scenario: string
  difficulty: TeacherPhraseDifficulty
  grades: TeacherGrade[]
  tips: string[]
  cautions: string[]
}

export interface TeacherPhraseCategory {
  id: string
  title: string
  titleEn: string
  description: string
  phrases: TeacherPhrase[]
}

export interface TeacherPhrasesData {
  version: string
  categories: TeacherPhraseCategory[]
}

export interface TeacherScenarioQuestion {
  id: string
  type: 'choice' | 'input'
  scenario: string
  correctPhrase: TeacherPhrase
  options?: TeacherPhrase[]
}

export interface TeacherPronunciationScore {
  phraseId: string
  score: number
  createdAt: number
}

export interface TeacherScenarioResult {
  correctCount: number
  totalCount: number
  score: number
  createdAt: number
}

export type VocabularyBookCategory = 'exam' | 'school' | 'professional'

export interface VocabularyBook {
  id: string
  name: string
  nameEn: string
  description: string
  file: string
  category: VocabularyBookCategory
}
