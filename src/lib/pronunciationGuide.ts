import ipaDict from '@/data/ipa-dict.json'

/** 生成的音标词典为 word -> /ipa/ 映射 */
const IPA_MAP = ipaDict as Record<string, string>

const MULTI_PHONEMES = [
  'tʃ', 'dʒ', 'aɪ', 'aʊ', 'eɪ', 'oʊ', 'ɔɪ', 'ɪə', 'eə', 'ʊə',
]

const VOWEL_PHONEMES = new Set([
  'ɑ', 'æ', 'ʌ', 'ə', 'ɝ', 'ɚ', 'ɔ', 'ɪ', 'e', 'i', 'o', 'u', 'ʊ', 'ɛ', 'a', 'ɒ', 'ɜ',
  'aɪ', 'aʊ', 'eɪ', 'oʊ', 'ɔɪ', 'ɪə', 'eə', 'ʊə',
])

/** 功能词及其常见弱读形式（弱读是连贯语流的关键） */
const WEAK_FORMS: Record<string, { weak: string; hint: string }> = {
  a: { weak: '/ə/', hint: '不定冠词 a 在句中弱读为 /ə/，不要读成 /eɪ/' },
  an: { weak: '/ən/', hint: 'an 弱读为 /ən/，并与后词首元音连读' },
  the: { weak: '/ðə/', hint: 'the 在辅音前读 /ðə/，在元音前读 /ði/' },
  and: { weak: '/ən/', hint: 'and 常弱读为 /ən/ 或 /n/，只保留鼻音' },
  of: { weak: '/əv/', hint: 'of 弱读为 /əv/，元音弱化为 /ə/' },
  to: { weak: '/tə/', hint: 'to 在辅音前弱读为 /tə/，元音前读 /tu/' },
  for: { weak: '/fə/', hint: 'for 弱读为 /fə/，卷舌音常省略' },
  from: { weak: '/frəm/', hint: 'from 弱读为 /frəm/' },
  at: { weak: '/ət/', hint: 'at 弱读为 /ət/' },
  as: { weak: '/əz/', hint: 'as 弱读为 /əz/' },
  than: { weak: '/ðən/', hint: 'than 弱读为 /ðən/' },
  that: { weak: '/ðət/', hint: '作连词/关系词时 that 弱读为 /ðət/' },
  but: { weak: '/bət/', hint: 'but 弱读为 /bət/' },
  can: { weak: '/kən/', hint: 'can 弱读为 /kən/，与 can\'t /kɑːnt/ 区分' },
  could: { weak: '/kəd/', hint: 'could 弱读为 /kəd/' },
  should: { weak: '/ʃəd/', hint: 'should 弱读为 /ʃəd/' },
  would: { weak: '/wəd/', hint: 'would 弱读为 /wəd/' },
  must: { weak: '/məst/', hint: 'must 弱读为 /məst/' },
  was: { weak: '/wəz/', hint: 'was 弱读为 /wəz/' },
  were: { weak: '/wɚ/', hint: 'were 弱读为 /wɚ/' },
  are: { weak: '/ɚ/', hint: 'are 弱读为 /ɚ/，常与前面主语连读' },
  is: { weak: '/ɪz/', hint: 'is 弱读为 /ɪz/ 或 /z/' },
  am: { weak: '/əm/', hint: 'am 弱读为 /əm/' },
  do: { weak: '/də/', hint: '助动词 do 弱读为 /də/' },
  does: { weak: '/dəz/', hint: 'does 弱读为 /dəz/' },
  did: { weak: '/dəd/', hint: 'did 弱读为 /dəd/' },
  have: { weak: '/həv/', hint: '助动词 have 弱读为 /həv/ 或 /əv/' },
  has: { weak: '/həz/', hint: 'has 弱读为 /həz/ 或 /əz/' },
  had: { weak: '/həd/', hint: 'had 弱读为 /həd/ 或 /əd/' },
  some: { weak: '/səm/', hint: 'some 弱读为 /səm/' },
  them: { weak: '/ðəm/', hint: 'them 弱读为 /ðəm/，h 音脱落' },
  him: { weak: '/ɪm/', hint: 'him 弱读为 /ɪm/，h 音脱落' },
  her: { weak: '/hɚ/', hint: 'her 弱读为 /hɚ/ 或 /ɚ/' },
  us: { weak: '/əs/', hint: 'us 弱读为 /əs/' },
  you: { weak: '/jə/', hint: 'you 弱读为 /jə/' },
  your: { weak: '/jɚ/', hint: 'your 弱读为 /jɚ/' },
  or: { weak: '/ɚ/', hint: 'or 弱读为 /ɚ/' },
  been: { weak: '/bɪn/', hint: 'been 弱读为 /bɪn/' },
  will: { weak: '/wəl/', hint: 'will 弱读为 /wəl/ 或 /l/' },
  shall: { weak: '/ʃəl/', hint: 'shall 弱读为 /ʃəl/' },
}

const FUNCTION_WORDS = new Set([
  ...Object.keys(WEAK_FORMS),
  'the', 'this', 'these', 'those', 'my', 'his', 'its', 'our', 'their',
  'in', 'on', 'by', 'with', 'about', 'into', 'over', 'after', 'before',
  'if', 'when', 'while', 'because', 'so', 'not', 'no', 'there', 'here',
])

export interface WordGuide {
  word: string
  ipa: string
  stressed: boolean
}

export interface LinkingGuide {
  from: string
  to: string
  type: 'consonant-vowel' | 'r-linking' | 'glide' | 'same-consonant'
  /** 前一个词的音标 */
  fromIpa: string
  /** 后一个词的音标 */
  toIpa: string
  /** 连起来读时的合成音标 */
  linkedIpa: string
  hint: string
}

export interface WeakFormGuide {
  word: string
  weak: string
  hint: string
}

/** 意群：按标点与连接词切出的朗读单元 */
export interface ThoughtGroup {
  text: string
  hint: string
}

export interface PronunciationGuide {
  words: WordGuide[]
  links: LinkingGuide[]
  weakForms: WeakFormGuide[]
  thoughtGroups: ThoughtGroup[]
  stressedWords: string[]
  rhythmTip: string
  pauseTip: string
  syllableCount: number
  missingIpa: string[]
}

/** 拆分 IPA 字符串为音素序列（处理 tʃ/dʒ/双元音等复合音素） */
export function parseIpa(ipa: string): string[] {
  const clean = ipa.replace(/[/ˈˌ.\s]/g, '')
  const out: string[] = []
  let i = 0
  while (i < clean.length) {
    const multi = MULTI_PHONEMES.find((p) => clean.startsWith(p, i))
    if (multi) {
      out.push(multi)
      i += multi.length
    } else {
      out.push(clean[i])
      i++
    }
  }
  return out
}

function isVowelPhoneme(p: string | undefined): boolean {
  return !!p && VOWEL_PHONEMES.has(p)
}

/** 查词音标：处理常见词形变化与连字符 */
export function lookupIpa(word: string): string | undefined {
  const w = word.toLowerCase().replace(/[^a-z'-]/g, '')
  if (!w) return undefined
  if (IPA_MAP[w]) return IPA_MAP[w]
  const variants = [
    w.replace(/'s$/, ''),
    w.replace(/s$/, ''),
    w.replace(/es$/, ''),
    w.replace(/ed$/, ''),
    w.replace(/ing$/, ''),
    w.replace(/-/g, ''),
  ]
  for (const v of variants) {
    if (v && v !== w && IPA_MAP[v]) return IPA_MAP[v]
  }
  return undefined
}

interface Token {
  word: string
  followedByPause: boolean
}

function tokenize(text: string): Token[] {
  const raw = text.trim().split(/\s+/)
  const tokens: Token[] = []
  for (const piece of raw) {
    const word = piece.replace(/[^A-Za-z'-]/g, '')
    if (!word) continue
    tokens.push({ word, followedByPause: /[.,!?;:]["')\]]?$/.test(piece) })
  }
  return tokens
}

function stripIpa(ipa: string): { first: string | undefined; last: string | undefined } {
  const phones = parseIpa(ipa)
  return { first: phones[0], last: phones[phones.length - 1] }
}

/** 生成连读条目，并给出两词音标与连读后的合成音标 */
function makeLink(
  from: string,
  to: string,
  fromIpa: string,
  toIpa: string,
  type: LinkingGuide['type'],
  glue: string,
  hint: string,
): LinkingGuide {
  const cleanA = fromIpa.replace(/^\/|\/$/g, '')
  let cleanB = toIpa.replace(/^\/|\/$/g, '')
  // 同辅音合并：后词开头的相同辅音只保留一次
  if (type === 'same-consonant') {
    const first = stripIpa(toIpa).first
    if (first && cleanB.startsWith(first)) cleanB = cleanB.slice(first.length)
  }
  return {
    from,
    to,
    type,
    fromIpa,
    toIpa,
    linkedIpa: `/${cleanA}${glue}${cleanB}/`,
    hint,
  }
}

/** 常见连接词：在它们之前切开，形成独立意群 */
const GROUP_BREAKERS = new Set([
  'and', 'but', 'or', 'so', 'because', 'when', 'if', 'while', 'that', 'which',
  'who', 'after', 'before', 'until', 'although', 'though', 'since', 'then',
])

/** 按标点与连接词把句子切成意群（每组 2-8 词），用于意群朗读训练 */
export function splitThoughtGroups(text: string): ThoughtGroup[] {
  const chunks = text.match(/[^,.!?;:]+[,.!?;:]?/g) ?? [text]
  const groups: ThoughtGroup[] = []

  for (const chunk of chunks) {
    const trimmed = chunk.trim()
    if (!trimmed) continue
    const words = trimmed.replace(/[^A-Za-z0-9'\-\s]/g, ' ').split(/\s+/).filter(Boolean)
    if (words.length === 0) continue

    const endPunct = trimmed.match(/[,.!?;:]$/)?.[0]
    const parts = splitByBreakers(words)
    parts.forEach((part, index) => {
      const isLast = index === parts.length - 1
      groups.push({
        text: part.join(' '),
        hint: isLast ? trailingHint(endPunct) : '意群内连贯，读完再换气',
      })
    })
  }

  return groups
}

/** 在连接词前切分，并把超过 8 词的意群再均分，避免一口气读不完 */
function splitByBreakers(words: string[]): string[][] {
  const parts: string[][] = []
  let current: string[] = []
  for (const word of words) {
    if (current.length >= 3 && GROUP_BREAKERS.has(word.toLowerCase())) {
      parts.push(current)
      current = []
    }
    current.push(word)
  }
  if (current.length > 0) parts.push(current)

  const limited: string[][] = []
  for (const part of parts) {
    if (part.length <= 8) {
      limited.push(part)
      continue
    }
    for (let i = 0; i < part.length; i += 8) limited.push(part.slice(i, i + 8))
  }
  return limited
}

function trailingHint(punct: string | undefined): string {
  if (punct === '.' || punct === '!') return '句末降调，停顿约 0.5 秒'
  if (punct === '?' || punct === ';') return '句末稍作上扬，停顿约 0.5 秒'
  if (punct === ',' || punct === ':') return '此处轻停约 0.3 秒，语流保持连贯'
  return '句末停顿约 0.5 秒'
}

export interface GrammarNote {
  label: string
  detail: string
}

const MODAL_VERBS = new Set([
  'can', 'could', 'may', 'might', 'must', 'should', 'would', 'will', 'shall',
])

const IMPERATIVE_VERBS = new Set([
  'open', 'close', 'look', 'listen', 'read', 'write', 'turn', 'take', 'put', 'come',
  'go', 'sit', 'stand', 'raise', 'repeat', 'answer', 'tell', 'show', 'give', 'try',
  'keep', 'stop', 'please', 'let', 'make', 'use', 'check', 'circle', 'underline',
  'translate', 'compare', 'work', 'talk', 'speak', 'say',
])

const PAST_TENSE_EXCEPTIONS = new Set(['need', 'feed', 'seed', 'speed', 'indeed', 'hundred'])

/** 规则化的句子语法讲解：句型、时态、语态、情态动词、从句与核心结构 */
export function explainSentenceGrammar(text: string): GrammarNote[] {
  const trimmed = text.trim()
  const words = trimmed.replace(/[^A-Za-z'\-\s]/g, ' ').split(/\s+/).filter(Boolean)
  if (words.length === 0) return []

  const lower = words.map((w) => w.toLowerCase())
  const notes: GrammarNote[] = []
  const isQuestion = /\?\s*$/.test(trimmed)
  const wh = ['what', 'where', 'when', 'why', 'who', 'whom', 'whose', 'which', 'how']

  if (isQuestion && wh.includes(lower[0])) {
    notes.push({ label: '句型', detail: `特殊疑问句（${words[0]} 开头），需要用具体信息回答。` })
  } else if (isQuestion) {
    notes.push({ label: '句型', detail: `一般疑问句（${words[0]} 开头），用 Yes / No 回答。` })
  } else if (IMPERATIVE_VERBS.has(lower[0])) {
    notes.push({ label: '句型', detail: `祈使句（${words[0]} 开头），省略主语 you，表示指令或请求。` })
  } else {
    notes.push({ label: '句型', detail: '陈述句，用来陈述事实、说明或描述。' })
  }

  const beForms = new Set(['is', 'are', 'am', 'was', 'were', 'be', 'been'])
  const isPastParticiple = (w: string | undefined) =>
    !!w && w.length >= 4 && w.endsWith('ed') && !PAST_TENSE_EXCEPTIONS.has(w)

  if (lower.includes('will') || lower.includes('shall')) {
    notes.push({ label: '时态', detail: '一般将来时：will / shall + 动词原形。' })
  } else if (lower.some((w, i) => beForms.has(w) && lower[i + 1]?.endsWith('ing'))) {
    notes.push({ label: '时态', detail: '进行时：be + 动词-ing，强调动作正在进行。' })
  } else if (
    lower.some((w, i) => (w === 'have' || w === 'has' || w === 'had') && isPastParticiple(lower[i + 1]))
  ) {
    notes.push({ label: '时态', detail: '完成时：have / has / had + 过去分词，表示已完成或持续到现在的动作。' })
  } else if (['did', 'was', 'were'].some((w) => lower.includes(w)) || lower.some(isPastParticiple)) {
    notes.push({ label: '时态', detail: '一般过去时：动词用过去式，描述过去发生的事。' })
  } else {
    notes.push({ label: '时态', detail: '一般现在时：动词用原形或第三人称单数 -s，表示习惯、事实或指令。' })
  }

  if (lower.some((w, i) => beForms.has(w) && isPastParticiple(lower[i + 1]))) {
    notes.push({ label: '语态', detail: '被动语态：be + 过去分词，强调动作的承受者。' })
  }

  const modal = lower.find((w) => MODAL_VERBS.has(w))
  if (modal) {
    notes.push({ label: '情态动词', detail: `${modal} + 动词原形，表示${modalHint(modal)}。` })
  }

  const clause = lower.find((w) =>
    ['that', 'which', 'who', 'because', 'if', 'when', 'while', 'although', 'though', 'after', 'before'].includes(w),
  )
  if (clause) {
    notes.push({ label: '从句', detail: `含 ${clause} 引导的从句，注意从句使用陈述语序（主语 + 谓语）。` })
  }

  const beIdx = lower.findIndex((w) => beForms.has(w))
  if (beIdx >= 0 && lower[beIdx + 1] && !lower[beIdx + 1].endsWith('ing') && !isPastParticiple(lower[beIdx + 1])) {
    notes.push({ label: '结构', detail: '主系表结构：主语 + be 动词 + 表语（形容词 / 名词），说明状态或身份。' })
  } else {
    notes.push({ label: '结构', detail: '主谓（宾）结构：主语 + 谓语动词，必要时带宾语或状语。' })
  }

  return notes
}

function modalHint(modal: string): string {
  const hints: Record<string, string> = {
    can: '能力或许可',
    could: '委婉请求或过去能力',
    may: '许可或推测',
    might: '较弱的推测',
    must: '必须或强烈推测',
    should: '建议或应当',
    would: '意愿或委婉请求',
    will: '将来或意愿',
    shall: '将来或提议',
  }
  return hints[modal] ?? '语气'
}

/** 生成一条教师用语的发音指导：音标、重音、连读、弱读 */
export function buildPronunciationGuide(text: string): PronunciationGuide {
  const tokens = tokenize(text)
  const words: WordGuide[] = []
  const missingIpa: string[] = []

  for (const token of tokens) {
    const ipa = lookupIpa(token.word)
    if (!ipa) missingIpa.push(token.word)
    words.push({
      word: token.word,
      ipa: ipa ?? '',
      stressed: !FUNCTION_WORDS.has(token.word.toLowerCase()),
    })
  }

  const links: LinkingGuide[] = []
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i].followedByPause) continue
    const a = tokens[i].word
    const b = tokens[i + 1].word
    const ipaA = lookupIpa(a)
    const ipaB = lookupIpa(b)
    if (!ipaA || !ipaB) continue
    const lastA = stripIpa(ipaA).last
    const firstB = stripIpa(ipaB).first
    if (!lastA || !firstB) continue

    if (!isVowelPhoneme(lastA) && isVowelPhoneme(firstB)) {
      links.push(
        makeLink(a, b, ipaA, ipaB, 'consonant-vowel', '', `${a} 的尾音 /${lastA}/ 与 ${b} 的首音 /${firstB}/ 连读`),
      )
      continue
    }

    if (isVowelPhoneme(lastA) && isVowelPhoneme(firstB)) {
      const front = ['i', 'ɪ', 'eɪ', 'aɪ', 'ɔɪ']
      const back = ['u', 'ʊ', 'oʊ', 'aʊ']
      if (front.includes(lastA)) {
        links.push(
          makeLink(a, b, ipaA, ipaB, 'glide', 'j', `${a} 以元音 /${lastA}/ 结尾，接 ${b} 时加轻微 /j/ 滑音`),
        )
      } else if (back.includes(lastA)) {
        links.push(
          makeLink(a, b, ipaA, ipaB, 'glide', 'w', `${a} 以元音 /${lastA}/ 结尾，接 ${b} 时加轻微 /w/ 滑音`),
        )
      }
      continue
    }

    if (lastA === firstB && !isVowelPhoneme(lastA)) {
      links.push(
        makeLink(a, b, ipaA, ipaB, 'same-consonant', '', `${a} 与 ${b} 相邻处是同一个辅音 /${lastA}/，合并只发一次`),
      )
      continue
    }

    if (/r$|re$/.test(a.toLowerCase()) && isVowelPhoneme(firstB)) {
      links.push(
        makeLink(a, b, ipaA, ipaB, 'r-linking', '', `${a} 词尾的 r 与 ${b} 的首元音连读，产生 /r/ 音`),
      )
    }
  }

  const weakForms: WeakFormGuide[] = []
  const seen = new Set<string>()
  for (const token of tokens) {
    const key = token.word.toLowerCase()
    if (seen.has(key)) continue
    const weak = WEAK_FORMS[key]
    if (weak) {
      weakForms.push({ word: token.word, weak: weak.weak, hint: weak.hint })
      seen.add(key)
    }
  }

  let syllableCount = 0
  for (const w of words) {
    const phones = parseIpa(w.ipa)
    syllableCount += phones.filter((p) => isVowelPhoneme(p)).length
  }

  const stressedWords = words.filter((w) => w.stressed).map((w) => w.word)
  const thoughtGroups = splitThoughtGroups(text)

  return {
    words,
    links: links.slice(0, 6),
    weakForms: weakForms.slice(0, 8),
    thoughtGroups,
    stressedWords,
    rhythmTip:
      '句子重音落在实词（名词、动词、形容词、副词）上，冠词、介词、连词等功能词弱读，形成轻重交替的节奏。',
    pauseTip: `共 ${syllableCount} 个音节、${thoughtGroups.length} 个意群。按意群一组一组读，组内连贯不停顿，逗号处约 0.3 秒，句末约 0.5 秒。`,
    syllableCount,
    missingIpa,
  }
}
