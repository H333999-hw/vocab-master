import { useEffect, useMemo } from 'react'
import { useAppStore } from '@/store/appStore'
import type { WordEntry } from '@/types'
import { loadStarterData } from '@/lib/dictionary'

export function useVocab() {
  const { vocabItems, vocabLoading, loadVocabItems } = useAppStore()

  useEffect(() => {
    void loadVocabItems()
  }, [loadVocabItems])

  return { vocabItems, vocabLoading, refresh: loadVocabItems }
}

export async function getVocabWordEntries(items: { wordId: string }[]): Promise<WordEntry[]> {
  const starter = await loadStarterData()
  const map = new Map(starter.map((w) => [w.id, w]))
  return items.map((item) => map.get(item.wordId)).filter(Boolean) as WordEntry[]
}

export function useVocabWordMap() {
  const { vocabItems } = useVocab()

  return useMemo(() => {
    const map = new Map<string, typeof vocabItems[0]>()
    for (const item of vocabItems) {
      map.set(item.wordId, item)
    }
    return map
  }, [vocabItems])
}
