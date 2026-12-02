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
    /** null 表示浏览器无法判断内容（未启用语音识别） */
    accuracy: number | null
    fluency: number
    stress: number
    overall: number
    recognizedText?: string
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
  /** 分项得分（旧数据可能没有） */
  accuracy?: number
  fluency?: number
  stress?: number
  linking?: number
  thoughtGroups?: number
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

/** 语法板块：时态语态 / 三大从句 / 虚拟语气 / 主谓一致 */
export type GrammarCategoryId = 'tense-voice' | 'clauses' | 'subjunctive' | 'agreement'

/** 口语练习句：中英文 + 可选提示 */
export interface GrammarPractice {
  id: string
  en: string
  zh: string
  /** 练习提示/适用情境 */
  hint?: string
}

/** 单个语法知识点：中英文结合的详细讲解 + 口语练习句（无例句展示） */
export interface GrammarLesson {
  id: string
  category: GrammarCategoryId
  title: string
  titleEn: string
  /** 中文简介 */
  summary: string
  /** 英文简介 */
  summaryEn: string
  /** 结构公式，如 "主语 + have/has + 过去分词" */
  formula?: string
  /** 中文详细讲解要点（与 explanationEn 一一对应） */
  explanation: string[]
  /** 英文详细讲解要点（与 explanation 一一对应） */
  explanationEn: string[]
  /** 常见错误说明（中文） */
  mistakes?: string[]
  /** 口语练习句，用于朗读与录音评分 */
  practice: GrammarPractice[]
}

/** 语法板块分组 */
export interface GrammarCategory {
  id: GrammarCategoryId
  title: string
  titleEn: string
  description: string
  lessons: GrammarLesson[]
}
