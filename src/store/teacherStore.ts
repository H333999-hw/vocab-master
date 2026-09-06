import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  TeacherGrade,
  TeacherPhraseDifficulty,
  TeacherPronunciationScore,
  TeacherScenarioResult,
} from '@/types'

interface TeacherState {
  // UI state
  currentCategory: string
  difficultyFilter: TeacherPhraseDifficulty | 'all'
  gradeFilter: TeacherGrade | 'all'
  searchQuery: string
  uiLanguage: 'zh' | 'en'

  // Learning data (persisted)
  favorites: string[]
  mastered: string[]
  studyTimeMinutes: number
  pronunciationScores: TeacherPronunciationScore[]
  scenarioResults: TeacherScenarioResult[]

  // Actions
  setCategory: (category: string) => void
  setDifficultyFilter: (difficulty: TeacherPhraseDifficulty | 'all') => void
  setGradeFilter: (grade: TeacherGrade | 'all') => void
  setSearchQuery: (query: string) => void
  setUiLanguage: (lang: 'zh' | 'en') => void
  toggleFavorite: (phraseId: string) => void
  markMastered: (phraseId: string) => void
  unmarkMastered: (phraseId: string) => void
  recordStudyTime: (minutes: number) => void
  addPronunciationScore: (score: TeacherPronunciationScore) => void
  addScenarioResult: (result: TeacherScenarioResult) => void
  isFavorite: (phraseId: string) => boolean
  isMastered: (phraseId: string) => boolean
  resetFilters: () => void
}

export const useTeacherStore = create<TeacherState>()(
  persist(
    (set, get) => ({
      currentCategory: 'all',
      difficultyFilter: 'all',
      gradeFilter: 'all',
      searchQuery: '',
      uiLanguage: 'zh',

      favorites: [],
      mastered: [],
      studyTimeMinutes: 0,
      pronunciationScores: [],
      scenarioResults: [],

      setCategory: (category) => set({ currentCategory: category }),
      setDifficultyFilter: (difficulty) => set({ difficultyFilter: difficulty }),
      setGradeFilter: (grade) => set({ gradeFilter: grade }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      setUiLanguage: (lang) => set({ uiLanguage: lang }),

      toggleFavorite: (phraseId) => {
        const favorites = get().favorites
        const next = favorites.includes(phraseId)
          ? favorites.filter((id) => id !== phraseId)
          : [...favorites, phraseId]
        set({ favorites: next })
      },

      markMastered: (phraseId) => {
        if (!get().mastered.includes(phraseId)) {
          set({ mastered: [...get().mastered, phraseId] })
        }
      },

      unmarkMastered: (phraseId) => {
        set({ mastered: get().mastered.filter((id) => id !== phraseId) })
      },

      recordStudyTime: (minutes) => {
        if (minutes > 0) {
          set({ studyTimeMinutes: get().studyTimeMinutes + minutes })
        }
      },

      addPronunciationScore: (score) => {
        set({ pronunciationScores: [...get().pronunciationScores, score] })
      },

      addScenarioResult: (result) => {
        set({ scenarioResults: [...get().scenarioResults, result] })
      },

      isFavorite: (phraseId) => get().favorites.includes(phraseId),
      isMastered: (phraseId) => get().mastered.includes(phraseId),

      resetFilters: () =>
        set({
          currentCategory: 'all',
          difficultyFilter: 'all',
          gradeFilter: 'all',
          searchQuery: '',
        }),
    }),
    {
      name: 'vocab-teacher-preferences',
      partialize: (state) => ({
        favorites: state.favorites,
        mastered: state.mastered,
        studyTimeMinutes: state.studyTimeMinutes,
        pronunciationScores: state.pronunciationScores,
        scenarioResults: state.scenarioResults,
        uiLanguage: state.uiLanguage,
      }),
    },
  ),
)
