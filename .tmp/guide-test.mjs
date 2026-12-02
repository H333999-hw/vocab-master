import fs from 'node:fs'

const IPA_MAP = JSON.parse(fs.readFileSync('src/data/ipa-dict.json', 'utf8'))

const MULTI_PHONEMES = ['tʃ', 'dʒ', 'aɪ', 'aʊ', 'eɪ', 'oʊ', 'ɔɪ', 'ɪə', 'eə', 'ʊə']
const VOWEL_PHONEMES = new Set(['ɑ', 'æ', 'ʌ', 'ə', 'ɝ', 'ɚ', 'ɔ', 'ɪ', 'e', 'i', 'o', 'u', 'ʊ', 'ɛ', 'a', 'ɒ', 'ɜ', 'aɪ', 'aʊ', 'eɪ', 'oʊ', 'ɔɪ', 'ɪə', 'eə', 'ʊə'])
const WEAK_FORMS = { a: {}, an: {}, the: {}, and: {}, of: {}, to: {}, in: {}, for: {}, as: {}, this: {}, you: {}, can: {}, at: {} }

function parseIpa(ipa) {
  const clean = ipa.replace(/[/ˈˌ.\s]/g, '')
  const out = []
  let i = 0
  while (i < clean.length) {
    const multi = MULTI_PHONEMES.find((p) => clean.startsWith(p, i))
    if (multi) { out.push(multi); i += multi.length } else { out.push(clean[i]); i++ }
  }
  return out
}
const isVowelPhoneme = (p) => !!p && VOWEL_PHONEMES.has(p)

function lookupIpa(word) {
  const w = word.toLowerCase().replace(/[^a-z'-]/g, '')
  if (!w) return undefined
  if (IPA_MAP[w]) return IPA_MAP[w]
  const variants = [w.replace(/'s$/, ''), w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ed$/, ''), w.replace(/ing$/, ''), w.replace(/-/g, '')]
  for (const v of variants) if (v && v !== w && IPA_MAP[v]) return IPA_MAP[v]
  return undefined
}

function tokenize(text) {
  const raw = text.trim().split(/\s+/)
  const tokens = []
  for (const piece of raw) {
    const word = piece.replace(/[^A-Za-z'-]/g, '')
    if (!word) continue
    tokens.push({ word, followedByPause: /[.,!?;:]["')\]]?$/.test(piece) })
  }
  return tokens
}

function stripIpa(ipa) {
  const phones = parseIpa(ipa)
  return { first: phones[0], last: phones[phones.length - 1] }
}

function build(text) {
  const tokens = tokenize(text)
  const links = []
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i].followedByPause) continue
    const a = tokens[i].word
    const b = tokens[i + 1].word
    const ipaA = lookupIpa(a)
    const ipaB = lookupIpa(b)
    console.log(`pair ${a}(${ipaA}) + ${b}(${ipaB})`)
    if (!ipaA || !ipaB) continue
    const lastA = stripIpa(ipaA).last
    const firstB = stripIpa(ipaB).first
    console.log('   lastA', lastA, 'vowel?', isVowelPhoneme(lastA), '| firstB', firstB, 'vowel?', isVowelPhoneme(firstB))
    if (!isVowelPhoneme(lastA) && isVowelPhoneme(firstB)) {
      links.push({ from: a, to: b, type: 'cv' })
      continue
    }
    if (isVowelPhoneme(lastA) && isVowelPhoneme(firstB)) {
      links.push({ from: a, to: b, type: 'glide' })
      continue
    }
    if (lastA === firstB && !isVowelPhoneme(lastA)) {
      links.push({ from: a, to: b, type: 'same' })
      continue
    }
    if (/r$|re$/.test(a.toLowerCase()) && isVowelPhoneme(firstB)) {
      links.push({ from: a, to: b, type: 'r' })
    }
  }
  return links
}

console.log('RESULT:', JSON.stringify(build('Can you explain this in English?'), null, 2))
