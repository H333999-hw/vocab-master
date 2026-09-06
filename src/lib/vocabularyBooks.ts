import type { VocabularyBook, WordEntry } from '@/types'

export const VOCABULARY_BOOKS: VocabularyBook[] = [
  {
    id: 'ielts-words',
    name: '雅思单词',
    nameEn: 'IELTS Words',
    description: '雅思考试高频核心单词，覆盖听说读写四项',
    file: '/data/ielts-words.json',
    category: 'exam',
  },
  {
    id: 'ielts-phrases',
    name: '雅思词组',
    nameEn: 'IELTS Phrases',
    description: '雅思考试高频词组与搭配，含动词短语、习语、学术搭配',
    file: '/data/ielts-phrases.json',
    category: 'exam',
  },
  {
    id: 'junior7a',
    name: '七年级上册',
    nameEn: 'Junior 7A (PEP)',
    description: '人教版七年级上册单词表，含 Starter Units 1-3 及 Units 1-9',
    file: '/data/junior7a-words.json',
    category: 'school',
  },
  {
    id: 'junior7b',
    name: '七年级下册',
    nameEn: 'Junior 7B (PEP)',
    description: '人教版七年级下册单词表，Units 1-12',
    file: '/data/junior7b-words.json',
    category: 'school',
  },
  {
    id: 'junior8a',
    name: '八年级上册',
    nameEn: 'Junior 8A (PEP)',
    description: '人教版八年级上册单词表，Units 1-10',
    file: '/data/junior8a-words.json',
    category: 'school',
  },
  {
    id: 'junior8b',
    name: '八年级下册',
    nameEn: 'Junior 8B (PEP)',
    description: '人教版八年级下册单词表，Units 1-10',
    file: '/data/junior8b-words.json',
    category: 'school',
  },
  {
    id: 'junior9',
    name: '九年级全册',
    nameEn: 'Junior 9 (PEP)',
    description: '人教版九年级全一册单词表，Units 1-14',
    file: '/data/junior9-words.json',
    category: 'school',
  },
  {
    id: 'senior-m1',
    name: '高中必修1',
    nameEn: 'Senior Compulsory 1 (PEP 2019)',
    description: '人教版高中英语（2019新课标）必修第一册单词表',
    file: '/data/senior-m1-words.json',
    category: 'school',
  },
  {
    id: 'senior-m2',
    name: '高中必修2',
    nameEn: 'Senior Compulsory 2 (PEP 2019)',
    description: '人教版高中英语（2019新课标）必修第二册单词表',
    file: '/data/senior-m2-words.json',
    category: 'school',
  },
  {
    id: 'senior-m3',
    name: '高中必修3',
    nameEn: 'Senior Compulsory 3 (PEP 2019)',
    description: '人教版高中英语（2019新课标）必修第三册单词表',
    file: '/data/senior-m3-words.json',
    category: 'school',
  },
  {
    id: 'senior-s1',
    name: '选择性必修1',
    nameEn: 'Senior Selective 1 (PEP 2019)',
    description: '人教版高中英语（2019新课标）选择性必修第一册单词表',
    file: '/data/senior-s1-words.json',
    category: 'school',
  },
  {
    id: 'senior-s2',
    name: '选择性必修2',
    nameEn: 'Senior Selective 2 (PEP 2019)',
    description: '人教版高中英语（2019新课标）选择性必修第二册单词表',
    file: '/data/senior-s2-words.json',
    category: 'school',
  },
  {
    id: 'senior-s3',
    name: '选择性必修3',
    nameEn: 'Senior Selective 3 (PEP 2019)',
    description: '人教版高中英语（2019新课标）选择性必修第三册单词表',
    file: '/data/senior-s3-words.json',
    category: 'school',
  },
  {
    id: 'senior-s4',
    name: '选择性必修4',
    nameEn: 'Senior Selective 4 (PEP 2019)',
    description: '人教版高中英语（2019新课标）选择性必修第四册单词表',
    file: '/data/senior-s4-words.json',
    category: 'school',
  },
  {
    id: 'trade-words',
    name: '外贸词书',
    nameEn: 'Foreign Trade Words',
    description: '外贸行业核心词汇，涵盖询盘、报价、运输、结算',
    file: '/data/trade-words.json',
    category: 'professional',
  },
]

const bookCache = new Map<string, WordEntry[]>()

export async function loadBookWords(bookId: string): Promise<WordEntry[]> {
  if (bookCache.has(bookId)) return bookCache.get(bookId)!

  const book = VOCABULARY_BOOKS.find((b) => b.id === bookId)
  if (!book) return []

  try {
    const response = await fetch(book.file)
    if (!response.ok) return []
    const data = (await response.json()) as { words: WordEntry[] }
    const words = data.words ?? []
    bookCache.set(bookId, words)
    return words
  } catch (error) {
    console.error(`Failed to load book ${bookId}:`, error)
    return []
  }
}

export async function getBookWordCount(bookId: string): Promise<number> {
  const words = await loadBookWords(bookId)
  return words.length
}

export function getBookById(bookId: string): VocabularyBook | undefined {
  return VOCABULARY_BOOKS.find((b) => b.id === bookId)
}
