import type {
  TeacherGrade,
  TeacherPhrase,
  TeacherPhraseCategory,
  TeacherPhraseDifficulty,
  TeacherPhrasesData,
  TeacherScenarioQuestion,
} from '@/types'
import { generateId, normalizeWord, shuffle } from '@/lib/utils'

const BASE = import.meta.env.BASE_URL
const TEACHER_PHRASE_FILES = [
  `${BASE}data/teacher-phrases.json`,
  `${BASE}data/teacher-phrases-senior.json`,
  `${BASE}data/teacher-phrases-college.json`,
  `${BASE}data/teacher-phrases-demo.json`,
]

let cachedData: TeacherPhrasesData | null = null

export async function loadTeacherPhrases(): Promise<TeacherPhrasesData> {
  if (cachedData) return cachedData
  const allCategories: TeacherPhraseCategory[] = []
  for (const file of TEACHER_PHRASE_FILES) {
    try {
      const response = await fetch(file)
      if (response.ok) {
        const data = (await response.json()) as TeacherPhrasesData
        allCategories.push(...data.categories)
      }
    } catch (error) {
      console.error(`Failed to load ${file}:`, error)
    }
  }
  cachedData = { version: '2.0.0', categories: allCategories }
  return cachedData
}

export async function getTeacherCategories(): Promise<TeacherPhraseCategory[]> {
  const data = await loadTeacherPhrases()
  return data.categories
}

export async function getAllTeacherPhrases(): Promise<TeacherPhrase[]> {
  const data = await loadTeacherPhrases()
  return data.categories.flatMap((c) => c.phrases)
}

export async function getTeacherPhraseById(id: string): Promise<TeacherPhrase | undefined> {
  const phrases = await getAllTeacherPhrases()
  return phrases.find((p) => p.id === id)
}

export interface TeacherPhraseFilters {
  categoryId?: string
  difficulty?: TeacherPhraseDifficulty | 'all'
  grade?: TeacherGrade | 'all'
  query?: string
}

export async function filterTeacherPhrases(filters: TeacherPhraseFilters): Promise<TeacherPhrase[]> {
  const data = await loadTeacherPhrases()
  let phrases = data.categories.flatMap((c) => c.phrases)

  if (filters.categoryId && filters.categoryId !== 'all') {
    const category = data.categories.find((c) => c.id === filters.categoryId)
    phrases = category?.phrases ?? []
  }

  if (filters.difficulty && filters.difficulty !== 'all') {
    phrases = phrases.filter((p) => p.difficulty === filters.difficulty)
  }

  if (filters.grade && filters.grade !== 'all') {
    phrases = phrases.filter((p) => p.grades.includes(filters.grade as TeacherGrade))
  }

  if (filters.query && filters.query.trim()) {
    const normalized = normalizeWord(filters.query)
    phrases = phrases.filter(
      (p) =>
        normalizeWord(p.en).includes(normalized) ||
        normalizeWord(p.zh).includes(normalized) ||
        normalizeWord(p.scenario).includes(normalized),
    )
  }

  return phrases
}

export async function searchTeacherPhrases(query: string, limit = 10): Promise<TeacherPhrase[]> {
  if (!query.trim()) return []
  const normalized = normalizeWord(query)
  const phrases = await getAllTeacherPhrases()
  return phrases
    .filter(
      (p) =>
        normalizeWord(p.en).includes(normalized) ||
        normalizeWord(p.zh).includes(normalized) ||
        normalizeWord(p.scenario).includes(normalized),
    )
    .slice(0, limit)
}

export type { TeacherScenarioQuestion }

export async function generateScenarioQuestions(count = 10): Promise<TeacherScenarioQuestion[]> {
  const phrases = await getAllTeacherPhrases()
  const selected = shuffle(phrases).slice(0, Math.min(count, phrases.length))

  return selected.map((correct) => {
    const isChoice = Math.random() < 0.7
    if (isChoice) {
      const distractors = shuffle(
        phrases.filter((p) => p.id !== correct.id && p.scenario !== correct.scenario),
      )
        .slice(0, 3)
        .concat(correct)
      return {
        id: generateId(),
        type: 'choice' as const,
        scenario: correct.scenario,
        correctPhrase: correct,
        options: shuffle(distractors),
      }
    }
    return {
      id: generateId(),
      type: 'input' as const,
      scenario: correct.scenario,
      correctPhrase: correct,
    }
  })
}
