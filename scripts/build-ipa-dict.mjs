// 从 CMU 发音词典生成精简版 IPA 数据（仅覆盖教师用语中出现的单词）
// 用法：node scripts/build-ipa-dict.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const cmu = require('cmu-pronouncing-dictionary')
const dict = cmu.dictionary ?? cmu

const ROOT = path.resolve(process.cwd())
const DATA_DIR = path.join(ROOT, 'public', 'data')

const PHONEME_MAP = {
  AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ',
  EH: 'ɛ', ER: 'ɝ', EY: 'eɪ', IH: 'ɪ', IY: 'i', OW: 'oʊ',
  OY: 'ɔɪ', UH: 'ʊ', UW: 'u',
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h',
  JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p',
  R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w',
  Y: 'j', Z: 'z', ZH: 'ʒ',
}

const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW'])

const SINGLE_ONSETS = new Set(['b', 'd', 'f', 'ɡ', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'ɹ', 's', 't', 'v', 'w', 'z', 'ʃ', 'ʒ', 'θ', 'ð', 'tʃ', 'dʒ'])
const MULTI_ONSETS = new Set([
  'pl', 'pɹ', 'bl', 'bɹ', 'tɹ', 'dɹ', 'kl', 'kɹ', 'ɡl', 'ɡɹ', 'fl', 'fɹ',
  'sl', 'sp', 'st', 'sk', 'sm', 'sn', 'sw', 'tw', 'kw', 'ʃɹ', 'θɹ',
  'spl', 'spɹ', 'stɹ', 'skɹ', 'skw',
])

function isLegalOnset(phonemes) {
  const joined = phonemes.join('')
  if (phonemes.length === 0) return true
  if (phonemes.length === 1) return SINGLE_ONSETS.has(joined)
  return MULTI_ONSETS.has(joined)
}

/** 把 ARPAbet 音素序列转成带重音标记的 IPA */
function phonesToIpa(phones) {
  // 1. 划分音节：每个元音为核心，前面的辅音中取出合法起始辅音，其余归入上一音节尾
  const tokens = phones.map((p) => {
    const m = p.match(/^([A-Z]+)([012])?$/)
    return m ? { base: m[1], stress: m[2] ?? null } : { base: p, stress: null }
  })

  const vowels = []
  tokens.forEach((t, i) => {
    if (VOWELS.has(t.base)) vowels.push(i)
  })
  if (vowels.length === 0) {
    return '/' + tokens.map((t) => PHONEME_MAP[t.base] ?? '').join('') + '/'
  }

  // 每个元音对应一个音节的起始位置
  const syllableStarts = []
  for (let v = 0; v < vowels.length; v++) {
    const vowelIdx = vowels[v]
    const prevVowelIdx = v === 0 ? -1 : vowels[v - 1]
    const between = tokens.slice(prevVowelIdx + 1, vowelIdx)
    // 从右往左取最长的合法起始辅音
    let onsetLen = 0
    for (let take = Math.min(3, between.length); take >= 0; take--) {
      const cand = between.slice(between.length - take)
      if (isLegalOnset(cand.map((t) => PHONEME_MAP[t.base] ?? ''))) {
        onsetLen = take
        break
      }
    }
    syllableStarts.push(vowelIdx - onsetLen)
  }

  let out = ''
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (syllableStarts.includes(i)) {
      const vowelIdx = vowels[syllableStarts.indexOf(i)]
      const stress = tokens[vowelIdx].stress
      if (stress === '1') out += 'ˈ'
      else if (stress === '2') out += 'ˌ'
    }
    if (!VOWELS.has(t.base)) {
      out += PHONEME_MAP[t.base] ?? ''
      continue
    }
    if (t.base === 'AH' && t.stress === '0') out += 'ə'
    else if (t.base === 'ER' && t.stress === '0') out += 'ɚ'
    else out += PHONEME_MAP[t.base] ?? ''
  }
  return '/' + out + '/'
}

// 收集教师用语中出现的所有英文单词
const words = new Set()
for (const file of fs.readdirSync(DATA_DIR)) {
  if (!file.startsWith('teacher-phrases') || !file.endsWith('.json')) continue
  const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'))
  for (const cat of data.categories ?? []) {
    for (const phrase of cat.phrases ?? []) {
      for (const raw of String(phrase.en).toLowerCase().match(/[a-z][a-z'-]*/g) ?? []) {
        const w = raw.replace(/^['-]+|['-]+$/g, '')
        if (w) words.add(w)
      }
    }
  }
}

const result = {}
let hit = 0
for (const word of [...words].sort()) {
  const pron = dict[word]
  if (!pron) continue
  const first = pron.split(',')[0].trim().split(/\s+/)
  result[word] = phonesToIpa(first)
  hit++
}

const outPath = path.join(ROOT, 'src', 'data', 'ipa-dict.json')
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, JSON.stringify(result), 'utf8')

console.log(`words collected: ${words.size}, ipa generated: ${hit}`)
console.log(`output: ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`)
