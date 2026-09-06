import Dexie, { type EntityTable } from 'dexie'
import type { PronunciationRecord, VocabItem, WrongAnswer } from '@/types'

const DB_NAME = 'vocab-learning-db'
const DB_VERSION = 1

export interface CachedWord {
  id: string
  data: string
  fetchedAt: number
}

export interface UserPreference {
  id: string
  value: string
}

export const db = new Dexie(DB_NAME) as Dexie & {
  vocabItems: EntityTable<VocabItem, 'wordId'>
  pronunciationRecords: EntityTable<PronunciationRecord, 'id'>
  wrongAnswers: EntityTable<WrongAnswer, 'id'>
  cachedWords: EntityTable<CachedWord, 'id'>
  preferences: EntityTable<UserPreference, 'id'>
}

db.version(DB_VERSION).stores({
  vocabItems: 'wordId, status, addedAt, lastReviewedAt',
  pronunciationRecords: 'id, wordId, createdAt',
  wrongAnswers: 'id, wordId, questionType, sessionId, createdAt',
  cachedWords: 'id, fetchedAt',
  preferences: 'id',
})

export async function getVocabItems(): Promise<VocabItem[]> {
  return db.vocabItems.orderBy('addedAt').reverse().toArray()
}

export async function getVocabItem(wordId: string): Promise<VocabItem | undefined> {
  return db.vocabItems.get(wordId)
}

export async function addVocabItem(item: VocabItem): Promise<void> {
  await db.vocabItems.put(item)
}

export async function removeVocabItem(wordId: string): Promise<void> {
  await db.vocabItems.delete(wordId)
  await db.wrongAnswers.where('wordId').equals(wordId).delete()
  await db.pronunciationRecords.where('wordId').equals(wordId).delete()
}

export async function updateVocabItem(
  wordId: string,
  changes: Partial<VocabItem>,
): Promise<void> {
  await db.vocabItems.update(wordId, changes)
}

export async function getCachedWord(wordId: string): Promise<CachedWord | undefined> {
  return db.cachedWords.get(wordId)
}

export async function setCachedWord(wordId: string, data: string): Promise<void> {
  await db.cachedWords.put({ id: wordId, data, fetchedAt: Date.now() })
}

export async function getPreference(id: string): Promise<string | undefined> {
  const pref = await db.preferences.get(id)
  return pref?.value
}

export async function setPreference(id: string, value: string): Promise<void> {
  await db.preferences.put({ id, value })
}

export async function addWrongAnswer(answer: WrongAnswer): Promise<void> {
  await db.wrongAnswers.add(answer)
}

export async function getWrongAnswers(wordId?: string): Promise<WrongAnswer[]> {
  if (wordId) {
    return db.wrongAnswers.where('wordId').equals(wordId).reverse().sortBy('createdAt')
  }
  return db.wrongAnswers.orderBy('createdAt').reverse().toArray()
}

export async function removeWrongAnswer(id: string): Promise<void> {
  await db.wrongAnswers.delete(id)
}

export async function addPronunciationRecord(record: PronunciationRecord): Promise<void> {
  await db.pronunciationRecords.add(record)
}

export async function getPronunciationRecords(wordId: string): Promise<PronunciationRecord[]> {
  return db.pronunciationRecords
    .where('wordId')
    .equals(wordId)
    .reverse()
    .sortBy('createdAt')
}

export async function deletePronunciationRecord(id: string): Promise<void> {
  await db.pronunciationRecords.delete(id)
}

export async function cleanupOldRecords(maxRecords = 100): Promise<void> {
  const count = await db.pronunciationRecords.count()
  if (count > maxRecords) {
    const toDelete = await db.pronunciationRecords
      .orderBy('createdAt')
      .limit(count - maxRecords)
      .primaryKeys()
    await db.pronunciationRecords.bulkDelete(toDelete)
  }
}
