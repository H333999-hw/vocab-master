export interface DictNetDefinition {
  pos: string
  meaning: string
}

export interface DictNetPronunciation {
  accent: string
  phonetic: string
  audioUrl?: string
}

export interface DictNetResult {
  word: string
  phonetics: DictNetPronunciation[]
  definitions: DictNetDefinition[]
}

function cleanText(s: string | undefined | null): string {
  if (!s) return ''
  return s.replace(/\s+/g, ' ').trim()
}

export async function fetchDictionaryNet(word: string): Promise<DictNetResult | null> {
  const normalized = word.trim().toLowerCase()
  if (!normalized) return null

  try {
    const response = await fetch(`/api/dict-net/${encodeURIComponent(normalized)}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null

    const html = await response.text()
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    const h1 = cleanText(doc.querySelector('h1')?.textContent)
    if (!h1) return null

    const phonetics: DictNetPronunciation[] = []
    doc.querySelectorAll('.pronunciation-item').forEach((item) => {
      const accent = cleanText(item.querySelector('.pronunciation-label')?.textContent) || 'UK'
      const phonetic = cleanText(item.querySelector('.pronunciation-phonetic')?.textContent)
      const audioUrl = item.querySelector('.audio-btn')?.getAttribute('data-audio-url') ?? undefined
      if (phonetic || audioUrl) {
        phonetics.push({ accent, phonetic, audioUrl })
      }
    })

    const definitions: DictNetDefinition[] = []
    const sections = doc.querySelectorAll('.definition-section')
    sections.forEach((section) => {
      const pos = cleanText(section.querySelector('.pos-tag')?.textContent) || '释义'
      section.querySelectorAll('.definition-text').forEach((def) => {
        const meaning = cleanText(def.textContent)
        if (meaning) definitions.push({ pos, meaning })
      })
    })

    if (definitions.length === 0) {
      doc.querySelectorAll('ol li').forEach((li) => {
        const meaning = cleanText(li.textContent)
        if (meaning) definitions.push({ pos: '释义', meaning })
      })
    }

    return {
      word: h1,
      phonetics: phonetics.slice(0, 2),
      definitions: definitions.slice(0, 8),
    }
  } catch (error) {
    console.error('Dictionary.net fetch error:', error)
    return null
  }
}
