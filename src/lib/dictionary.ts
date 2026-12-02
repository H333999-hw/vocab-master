import type { WordDefinition, WordEntry } from '@/types'
import { normalizeWord } from '@/lib/utils'
import { getCachedWord, setCachedWord } from './db'

const API_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en'
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000
const API_TIMEOUT_MS = 3000
const BASE = import.meta.env.BASE_URL

let starterData: WordEntry[] | null = null

export async function loadStarterData(): Promise<WordEntry[]> {
  if (starterData) return starterData
  try {
    const [starterResponse, ieltsResponse] = await Promise.all([
      fetch(`${BASE}data/starter-vocab.json`),
      fetch(`${BASE}data/ielts-vocab.json`),
    ])
    if (!starterResponse.ok) throw new Error('Failed to load starter data')
    const starter = (await starterResponse.json()) as { words: WordEntry[] }
    const ielts = ieltsResponse.ok
      ? ((await ieltsResponse.json()) as { words: WordEntry[] })
      : { words: [] }
    starterData = [...starter.words, ...ielts.words]
    return starterData
  } catch (error) {
    console.error('Failed to load starter vocab:', error)
    starterData = []
    return starterData
  }
}

export function getStarterData(): WordEntry[] {
  return starterData ?? []
}

export async function fetchWordFromAPI(word: string): Promise<WordEntry | null> {
  const normalized = normalizeWord(word)
  const cached = await getCachedWord(normalized)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    try {
      return JSON.parse(cached.data) as WordEntry
    } catch {
      // ignore parse error and refetch
    }
  }

  try {
    const response = await fetch(`${API_BASE}/${encodeURIComponent(normalized)}`, {
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    })
    if (!response.ok) {
      if (response.status === 404) return null
      throw new Error(`API error: ${response.status}`)
    }
    const entries = (await response.json()) as Array<{
      word: string
      phonetic?: string
      phonetics?: Array<{ text?: string; audio?: string; sourceUrl?: string; license?: { name: string; url: string } }>
      meanings: Array<{
        partOfSpeech: string
        definitions: Array<{ definition: string; example?: string; synonyms: string[]; antonyms: string[] }>
        synonyms: string[]
        antonyms: string[]
      }>
      sourceUrls?: string[]
    }>

    const entry = entries[0]
    if (!entry) return null

    const usPhonetic = entry.phonetics?.find((p) => p.audio?.includes('-us.mp3') || p.audio?.includes('_us_'))
    const ukPhonetic = entry.phonetics?.find((p) => p.audio?.includes('-uk.mp3') || p.audio?.includes('_uk_'))
    const fallbackPhonetic = entry.phonetics?.find((p) => p.text)

    const definitions: WordDefinition[] = entry.meanings.flatMap((m) =>
      m.definitions.slice(0, 2).map((d) => ({
        pos: m.partOfSpeech,
        meaning: d.definition,
      })),
    )

    const apiEntry: WordEntry = {
      id: normalized,
      word: entry.word,
      ipaUs: usPhonetic?.text ?? fallbackPhonetic?.text ?? entry.phonetic,
      ipaUk: ukPhonetic?.text ?? fallbackPhonetic?.text ?? entry.phonetic,
      audioUsUrl: usPhonetic?.audio || entry.phonetics?.find((p) => p.audio)?.audio,
      audioUkUrl: ukPhonetic?.audio,
      definitions: definitions.length > 0 ? definitions : [{ pos: 'unknown', meaning: 'No definition available' }],
      phrases: [],
      examples: [],
      difficulty: 'medium',
    }

    await setCachedWord(normalized, JSON.stringify(apiEntry))
    return apiEntry
  } catch (error) {
    console.error('Dictionary API error:', error)
    return null
  }
}

export async function enrichWithStarter(apiEntry: WordEntry): Promise<WordEntry> {
  const starter = await loadStarterData()
  const match = starter.find((w) => w.id === apiEntry.id)
  if (!match) return apiEntry

  return {
    ...apiEntry,
    ipaUs: apiEntry.ipaUs || match.ipaUs,
    ipaUk: apiEntry.ipaUk || match.ipaUk,
    audioUsUrl: apiEntry.audioUsUrl || match.audioUsUrl,
    audioUkUrl: apiEntry.audioUkUrl || match.audioUkUrl,
    phrases: match.phrases.length > 0 ? match.phrases : apiEntry.phrases,
    examples: match.examples.length > 0 ? match.examples : apiEntry.examples,
    difficulty: match.difficulty,
    videoId: match.videoId,
  }
}

export async function lookupWord(word: string): Promise<WordEntry | null> {
  const normalized = normalizeWord(word)
  if (!normalized) return null

  const starter = await loadStarterData()
  const starterMatch = starter.find((w) => w.id === normalized)

  // Return starter data immediately for fast UX; enrich from API/cache in background.
  if (starterMatch) {
    void fetchWordFromAPI(normalized).then((apiEntry) => {
      if (apiEntry) void setCachedWord(normalized, JSON.stringify(apiEntry))
    })
    return starterMatch
  }

  const cached = await getCachedWord(normalized)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    try {
      return JSON.parse(cached.data) as WordEntry
    } catch {
      // ignore
    }
  }

  return fetchWordFromAPI(normalized)
}

export async function searchWords(query: string): Promise<WordEntry[]> {
  const normalized = normalizeWord(query)
  if (!normalized) return []

  const starter = await loadStarterData()
  return starter.filter((w) => w.word.includes(normalized) || w.definitions.some((d) => d.meaning.toLowerCase().includes(normalized)))
}
