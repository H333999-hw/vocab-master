import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { VocabItem, VocabStatus, WordEntry } from '@/types'
import {
  addVocabItem,
  getVocabItem,
  getVocabItems,
  removeVocabItem,
  updateVocabItem,
} from '@/lib/db'

interface AppState {
  accent: 'us' | 'uk'
  setAccent: (accent: 'us' | 'uk') => void

  vocabItems: VocabItem[]
  vocabLoading: boolean
  loadVocabItems: () => Promise<void>
  addToVocab: (word: WordEntry) => Promise<void>
  removeFromVocab: (wordId: string) => Promise<void>
  updateVocabStatus: (wordId: string, status: VocabStatus) => Promise<void>
  isInVocab: (wordId: string) => boolean
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      accent: 'us',
      setAccent: (accent) => set({ accent }),

      vocabItems: [],
      vocabLoading: false,

      loadVocabItems: async () => {
        set({ vocabLoading: true })
        const items = await getVocabItems()
        set({ vocabItems: items, vocabLoading: false })
      },

      addToVocab: async (word) => {
        const existing = await getVocabItem(word.id)
        if (existing) return
        const item: VocabItem = {
          wordId: word.id,
          status: 'new',
          tags: [],
          addedAt: Date.now(),
          reviewCount: 0,
        }
        await addVocabItem(item)
        await get().loadVocabItems()
      },

      removeFromVocab: async (wordId) => {
        await removeVocabItem(wordId)
        await get().loadVocabItems()
      },

      updateVocabStatus: async (wordId, status) => {
        await updateVocabItem(wordId, {
          status,
          lastReviewedAt: Date.now(),
          reviewCount: ((await getVocabItem(wordId))?.reviewCount ?? 0) + 1,
        })
        await get().loadVocabItems()
      },

      isInVocab: (wordId) => {
        return get().vocabItems.some((item) => item.wordId === wordId)
      },
    }),
    {
      name: 'vocab-app-preferences',
      partialize: (state) => ({ accent: state.accent }),
    },
  ),
)
