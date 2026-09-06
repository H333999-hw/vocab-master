import Fuse from 'fuse.js'
import type { WordEntry } from '@/types'
import { loadStarterData } from './dictionary'

let fuse: Fuse<WordEntry> | null = null

export async function getFuse(): Promise<Fuse<WordEntry>> {
  if (fuse) return fuse
  const words = await loadStarterData()
  fuse = new Fuse(words, {
    keys: [
      { name: 'word', weight: 0.6 },
      { name: 'definitions.meaning', weight: 0.25 },
      { name: 'phrases.text', weight: 0.1 },
    ],
    threshold: 0.4,
    includeScore: true,
  })
  return fuse
}

export async function fuzzySearch(query: string, limit = 10): Promise<WordEntry[]> {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return []
  const searchFuse = await getFuse()
  const results = searchFuse.search(normalized, { limit })
  return results.map((r) => r.item)
}
