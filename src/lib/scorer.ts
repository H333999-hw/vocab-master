import {
  averageCorrelation,
  blobToAudioBuffer,
  computeRMS,
  fetchAudioBuffer,
  resample,
} from './audio'
import type { SpeechRecognitionResult } from './speech'
import { splitThoughtGroups } from './pronunciationGuide'

/** 准确度的来源：识别比对 / 声学估算 / 无法判断 */
export type AccuracySource = 'recognition' | 'acoustic' | 'none'

export interface PronunciationScores {
  /** 内容准确度 0-100；null 表示浏览器无法判断内容（未启用语音识别） */
  accuracy: number | null
  fluency: number
  /** 重读弱读（重音起伏） */
  stress: number
  /** 连读衔接 0-100 */
  linking: number
  /** 意群读法 0-100 */
  thoughtGroups: number
  overall: number
  /** 语音识别实际听到的文本（浏览器不支持识别时为 undefined） */
  recognizedText?: string
  accuracySource: AccuracySource
}

/** 逐词比对结果，用于告诉用户哪些词没读清 */
export interface WordMatch {
  word: string
  status: 'correct' | 'missing'
}

/** 评分明细：在总分之外给出可解释的指标与改进建议 */
export interface ScoreDetails extends PronunciationScores {
  wordMatches: WordMatch[]
  extraWords: string[]
  /** 语速（词/分钟），无法估算时为 null */
  paceWpm: number | null
  pauseRatio: number
  voicedDurationSec: number
  matchedWords: number
  totalWords: number
  feedback: string[]
}

/** 评分诊断：用于在界面/控制台解释分数来源，便于排查问题 */
export interface ScoreDiagnostics {
  durationSec: number
  peakRms: number
  threshold: number
  voicedFrames: number
  totalFrames: number
  voicedRatio: number
  /** 识别器是否实际运行（浏览器支持） */
  recognitionAttempted: boolean
  /** 识别器是否返回了文本 */
  recognized: boolean
  /** 识别到的文本 */
  heard: string
  /** 是否检测到有效语音（声学） */
  voiceDetected: boolean
}

export interface ScoreOptions {
  /** 目标单词或句子文本，用于与语音识别结果比对 */
  targetText: string
  /**
   * 语音识别结果：
   * - undefined：浏览器不支持识别（未运行）
   * - null：识别器运行了但失败/无结果（如 Chrome 国内网络不可用）
   * - 对象：识别成功
   */
  recognition?: SpeechRecognitionResult | null
  /** 标准发音音频 URL（可选；跨域需目标站点允许 CORS，失败会静默跳过） */
  standardAudioUrl?: string
}

interface VoiceActivity {
  peak: number
  threshold: number
  voicedRatio: number
  /** 首末发声之间的有效发声占比（不含录音前后的静音） */
  activeRatio: number
  voicedFrames: number
  segmentCount: number
  pauseRatio: number
  voicedDurationSec: number
  meanVoicedRms: number
}

const RMS_WINDOW = 1024

export async function scorePronunciation(
  userBlob: Blob,
  options: ScoreOptions,
): Promise<{
  scores: PronunciationScores
  details: ScoreDetails
  waveformPeaks: number[]
  diagnostics: ScoreDiagnostics
}> {
  const userBuffer = await blobToAudioBuffer(userBlob)
  const frameSec = RMS_WINDOW / userBuffer.sampleRate
  const userRms = computeRMS(userBuffer, RMS_WINDOW)
  const voice = analyzeVoiceActivity(userRms, frameSec)

  const waveformPeaks = resample(userRms, 100).map((v) =>
    Math.min(1, v / Math.max(voice.peak, 0.001)),
  )

  const heard = options.recognition?.transcript?.trim() ?? ''
  const recognitionAttempted = options.recognition !== undefined
  const recognized = recognitionAttempted && !!heard
  // 可用性门控：语音识别成功返回文本，证明麦克风确实录到了语音，
  // 即使声学 RMS 分析因增益/格式异常偏低，也不应判为无声
  const voiceDetected = voice.peak >= 0.01 && voice.voicedFrames >= 3
  const effectiveVoice = voiceDetected || recognized

  let fluency = effectiveVoice ? scoreFluency(voice, options.targetText) : 0
  let stress = effectiveVoice ? scoreStress(userRms, voice) : 0
  // 识别成功但声学无声（RMS 异常）：给中性节奏分，避免清零
  if (recognized && !voiceDetected) {
    fluency = 0.6
    stress = 0.6
  }

  const { accuracy: contentScore, recognizedText } = await scoreAccuracy(options, userRms, voice)

  // 逐词比对：把"识别到的文本"和"目标句子"对齐，得出漏读/读错的词
  const alignment = alignWords(options.targetText, recognizedText)

  // 以逐词命中率为主（可直接解释），整体相似度为辅（对同义改写更宽容）
  // contentScore 为 null 时表示浏览器无法判断内容，准确度不参与计分
  const finalAccuracy =
    contentScore === null
      ? null
      : recognized
        ? clamp01(alignment.weightedRatio * 0.75 + contentScore * 0.25)
        : contentScore

  const accuracySource: AccuracySource =
    contentScore === null ? 'none' : recognized ? 'recognition' : 'acoustic'

  const wordCount = normalizeWords(options.targetText).length
  const isSentence = wordCount > 1
  const groups = splitThoughtGroups(options.targetText)

  let linking = effectiveVoice ? scoreLinking(voice, groups.length) : 0
  let thoughtGroups = effectiveVoice
    ? scoreThoughtGroups(voice, groups, recognized, recognizedText)
    : 0
  if (recognized && !voiceDetected) {
    linking = 0.6
    thoughtGroups = 0.6
  }

  // 语速：按有效发声时长估算（目标词数优先，识别成功时用实际说出的词数）
  const spokenWords = recognized
    ? normalizeWords(recognizedText).length
    : normalizeWords(options.targetText).length
  const paceWpm =
    voice.voicedDurationSec >= 0.5
      ? Math.round((spokenWords / voice.voicedDurationSec) * 60)
      : null

  const overall = computeOverall({
    accuracy: finalAccuracy,
    fluency,
    stress,
    linking,
    thoughtGroups,
    isSentence,
  })

  const scores: PronunciationScores = {
    accuracy: finalAccuracy === null ? null : Math.round(clamp01(finalAccuracy) * 100),
    fluency: Math.round(clamp01(fluency) * 100),
    stress: Math.round(clamp01(stress) * 100),
    linking: Math.round(clamp01(linking) * 100),
    thoughtGroups: Math.round(clamp01(thoughtGroups) * 100),
    overall,
    recognizedText: recognizedText || undefined,
    accuracySource,
  }

  const details: ScoreDetails = {
    ...scores,
    // 识别不可靠时不展示逐词比对，避免把所有词都标成"漏读"
    wordMatches: recognized ? alignment.matches : [],
    extraWords: recognized ? alignment.extra : [],
    paceWpm,
    pauseRatio: Math.round(voice.pauseRatio * 100) / 100,
    voicedDurationSec: Math.round(voice.voicedDurationSec * 10) / 10,
    matchedWords: recognized ? alignment.matched : 0,
    totalWords: recognized ? alignment.total : 0,
    feedback: buildFeedback({
      scores,
      recognized,
      accuracySource,
      matched: alignment.matched,
      total: alignment.total,
      missing: alignment.matches.filter((m) => m.status === 'missing'),
      paceWpm,
      pauseRatio: voice.pauseRatio,
    }),
  }

  const diagnostics: ScoreDiagnostics = {
    durationSec: Math.round(userBuffer.duration * 100) / 100,
    peakRms: Math.round(voice.peak * 10000) / 10000,
    threshold: Math.round(voice.threshold * 10000) / 10000,
    voicedFrames: voice.voicedFrames,
    totalFrames: userRms.length,
    voicedRatio: Math.round(voice.voicedRatio * 100) / 100,
    recognitionAttempted,
    recognized,
    heard,
    voiceDetected: effectiveVoice,
  }

  return { scores, details, waveformPeaks, diagnostics }
}

/** 功能词权重较低：识别器漏掉 to / the 这类词不应与漏掉实词同等扣分 */
const FUNCTION_WORD_WEIGHT = 0.6
const FUNCTION_WORD_SET = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'from',
  'by', 'with', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does',
  'did', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'should', 'shall',
  'may', 'might', 'must', 'not', 'no', 'this', 'that', 'these', 'those', 'it', 'its',
  'he', 'him', 'his', 'she', 'her', 'they', 'them', 'their', 'we', 'us', 'our',
  'you', 'your', 'i', 'my', 'me', 'there', 'here', 'so', 'if', 'when', 'while',
  'because', 'than',
])

/** 词级对齐：先全量精确匹配，再做模糊匹配，避免精确词被前面的模糊匹配抢占 */
function alignWords(
  target: string,
  heard: string,
): {
  matches: WordMatch[]
  extra: string[]
  matched: number
  total: number
  weightedRatio: number
} {
  const targetWords = normalizeWords(target)
  const heardWords = normalizeWords(heard)
  const used = new Array<boolean>(heardWords.length).fill(false)
  const matches: WordMatch[] = targetWords.map((w) => ({ word: w, status: 'missing' }))

  // 第一遍：全量精确匹配，避免顺序依赖
  targetWords.forEach((tw, ti) => {
    const idx = heardWords.findIndex((hw, i) => !used[i] && hw === tw)
    if (idx >= 0) {
      used[idx] = true
      matches[ti].status = 'correct'
    }
  })

  // 第二遍：对仍未命中的词做包含 / 编辑距离容错
  matches.forEach((m) => {
    if (m.status === 'correct') return
    const tw = m.word
    if (tw.length < 4) return
    let idx = heardWords.findIndex(
      (hw, i) => !used[i] && (hw.includes(tw) || tw.includes(hw)),
    )
    if (idx === -1) {
      const tolerance = tw.length >= 7 ? 2 : 1
      idx = heardWords.findIndex(
        (hw, i) => !used[i] && levenshtein([...tw], [...hw]) <= tolerance,
      )
    }
    if (idx >= 0) {
      used[idx] = true
      m.status = 'correct'
    }
  })

  // 按权重统计：实词 1 分，功能词 0.6 分
  const weighted = matches.reduce(
    (acc, m) => {
      const weight = FUNCTION_WORD_SET.has(m.word) ? FUNCTION_WORD_WEIGHT : 1
      return {
        matched: acc.matched + (m.status === 'correct' ? weight : 0),
        total: acc.total + weight,
      }
    },
    { matched: 0, total: 0 },
  )

  const extra = heardWords.filter((_, i) => !used[i])
  return {
    matches,
    extra,
    matched: matches.filter((m) => m.status === 'correct').length,
    total: targetWords.length,
    weightedRatio: weighted.total > 0 ? weighted.matched / weighted.total : 0,
  }
}

/** 识别文本逐词对齐结果：correct=与目标匹配，extra=多余/误识别 */
export interface HeardWord {
  word: string
  status: 'correct' | 'extra'
}

/**
 * 将识别文本按词与目标对齐，仅做精确匹配（归一化后完全一致才算读对）。
 * 返回每个识别词的状态，供界面逐词着色：correct 绿色，extra 红色。
 * 注意：这里不使用评分时的模糊容错——识别成 "tech" 与目标 "teach" 不同，
 * 应标红提示用户，而不是近似算对。
 */
export function alignHeardWords(target: string, heard: string): HeardWord[] {
  const targetNorm = normalizeWords(target)
  const heardRaw = heard.split(/\s+/).filter(Boolean)
  const heardNorm = heardRaw.map((w) => normalizeWords(w)[0] ?? '')
  const used = new Array(heardRaw.length).fill(false)

  targetNorm.forEach((tw) => {
    const idx = heardNorm.findIndex((hw, i) => !used[i] && hw === tw)
    if (idx >= 0) used[idx] = true
  })

  return heardRaw.map((word, i) => ({ word, status: used[i] ? 'correct' : 'extra' }))
}

/** 根据各项指标生成可执行的中文改进建议 */
function buildFeedback(input: {
  scores: PronunciationScores
  recognized: boolean
  accuracySource: AccuracySource
  matched: number
  total: number
  missing: WordMatch[]
  paceWpm: number | null
  pauseRatio: number
}): string[] {
  const tips: string[] = []
  const { scores, recognized, accuracySource, matched, total, missing } = input

  if (input.total === 0) return ['目标文本为空，无法评分。']

  if (accuracySource === 'none') {
    tips.push('当前浏览器未提供语音识别，无法判断内容是否读对；本次总分只依据流利度与重音节奏，建议使用 Edge 浏览器获得完整评分。')
  } else if (!recognized) {
    tips.push('语音识别没有返回文本（国内网络限制），准确度已根据语音时长、音量和节奏自动估算，评分仍然有效。')
  } else {
    const ratio = matched / total
    if (ratio >= 0.95) {
      tips.push('整句内容完整，没有明显漏词。')
    } else if (missing.length > 0) {
      const words = missing.slice(0, 5).map((m) => m.word).join('、')
      tips.push(`有 ${missing.length} 个词未被清晰识别：${words}。建议放慢语速、加重这些词的重音。`)
    }
  }

  if (scores.accuracy !== null && scores.accuracy < 70 && recognized) {
    tips.push('准确度偏低：注意词尾辅音（-s、-ed、-t/d）不要吞掉，连读时也要保留可辨识度。')
  }

  if (input.paceWpm !== null) {
    if (input.paceWpm > 180) {
      tips.push(`语速偏快（约 ${input.paceWpm} 词/分钟）。课堂用语建议 100-160 词/分钟，句末适当停顿。`)
    } else if (input.paceWpm < 90) {
      tips.push(`语速偏慢（约 ${input.paceWpm} 词/分钟）。可适当连贯，避免逐词蹦读。`)
    } else {
      tips.push(`语速合适（约 ${input.paceWpm} 词/分钟），接近课堂讲解的自然节奏。`)
    }
  }

  if (input.pauseRatio > 0.3) {
    tips.push('停顿偏多：先按意群分段练习，再逐步连成整句，减少词间碎片化停顿。')
  }

  if (scores.fluency < 65) {
    tips.push('流利度不足：建议先慢速跟读标准音频 2-3 遍，再逐步提速。')
  }

  if (scores.stress < 60) {
    tips.push('重音起伏不明显：把名词、动词、形容词读重，冠词、介词、连词读轻，形成对比。')
  }

  if (scores.linking > 0 && scores.linking < 60) {
    tips.push('连读不够：前一个词以辅音结尾、后一个词以元音开头时连起来读（如 take it 读作 /teɪkɪt/），词间不要逐个断开。')
  }

  if (scores.thoughtGroups > 0 && scores.thoughtGroups < 60) {
    tips.push('意群不够清晰：参考发音指导里的意群划分，一组一组读，组内连贯不停顿，组与组之间轻停换气。')
  }

  if (scores.overall >= 85) {
    tips.push('整体表现优秀，可以尝试挑战更长的句子或加入语调变化。')
  }

  return tips
}

/** 自适应语音活动检测：相对阈值 + 段切分 + 停顿统计 */
function analyzeVoiceActivity(rms: number[], frameSec: number): VoiceActivity {
  const total = rms.length
  const peak = total > 0 ? Math.max(...rms) : 0
  const sorted = total > 0 ? [...rms].sort((a, b) => a - b) : [0]
  const noiseFloor = sorted[Math.floor(sorted.length * 0.15)] ?? 0
  const threshold = Math.max(noiseFloor * 3, peak * 0.12, 0.004)

  const voiced = rms.map((v) => v >= threshold)
  const voicedFrames = voiced.filter(Boolean).length
  const voicedIdx = voiced.flatMap((v, i) => (v ? [i] : []))

  let pauseFrames = 0
  if (voicedIdx.length > 0) {
    for (let i = voicedIdx[0]; i <= voicedIdx[voicedIdx.length - 1]; i++) {
      if (!voiced[i]) pauseFrames++
    }
  }

  const gapFrames = Math.max(1, Math.round(0.22 / frameSec))
  const segmentCount = countSegments(voiced, gapFrames)
  const voicedSum = rms.filter((_, i) => voiced[i]).reduce((s, v) => s + v, 0)

  return {
    peak,
    threshold,
    voicedRatio: total > 0 ? voicedFrames / total : 0,
    activeRatio:
      voicedIdx.length > 0
        ? voicedFrames / (voicedIdx[voicedIdx.length - 1] - voicedIdx[0] + 1)
        : 0,
    voicedFrames,
    segmentCount: Math.max(1, segmentCount),
    pauseRatio: total > 0 ? pauseFrames / total : 0,
    voicedDurationSec: voicedFrames * frameSec,
    meanVoicedRms: voicedFrames > 0 ? voicedSum / voicedFrames : 0,
  }
}

function countSegments(voiced: boolean[], gapFrames: number): number {
  let segments = 0
  let inSegment = false
  let gapRun = 0
  for (const v of voiced) {
    if (v) {
      if (!inSegment) {
        segments++
        inSegment = true
      }
      gapRun = 0
    } else if (inSegment) {
      gapRun++
      if (gapRun >= gapFrames) inSegment = false
    }
  }
  return segments
}

/** 流利度：语音占比 40% + 停顿控制 35% + 时长合理性 25% */
function scoreFluency(voice: VoiceActivity, targetText: string): number {
  if (voice.peak < 0.01 || voice.voicedFrames < 3) return 0

  const ratioScore = voice.activeRatio >= 0.45 ? 1 : voice.activeRatio / 0.45
  const pauseScore = clamp01(1 - Math.max(0, voice.pauseRatio - 0.05) / 0.3)

  const syllables = estimateSyllables(targetText)
  const expectedSec = syllables * 0.22
  const durRatio = voice.voicedDurationSec / Math.max(expectedSec, 0.2)
  const durationScore =
    durRatio >= 0.5 && durRatio <= 2 ? 1 - Math.abs(Math.log2(durRatio)) / 3 : 0.4

  return clamp01(ratioScore * 0.4 + pauseScore * 0.35 + clamp01(durationScore) * 0.25)
}

/** 重音/节奏：语音帧能量的起伏度（平淡低分，有强弱节奏高分） */
function scoreStress(rms: number[], voice: VoiceActivity): number {
  if (voice.voicedFrames < 3 || voice.meanVoicedRms <= 0) return 0
  const voicedVals = rms.filter((v) => v >= voice.threshold)
  const mean = voice.meanVoicedRms
  const variance =
    voicedVals.reduce((s, v) => s + (v - mean) * (v - mean), 0) / voicedVals.length
  const cv = Math.sqrt(variance) / mean
  const variation = clamp01((cv - 0.12) / 0.5)
  const peakRatio = clamp01(voice.peak / Math.max(mean, 1e-6) / 3.7 - 0.32)
  return clamp01(0.25 + variation * 0.45 + peakRatio * 0.3)
}

/**
 * 连读衔接：好的连读会让发声段数与意群数接近，且发声内部空隙少。
 * 段数远多于意群数说明逐词断裂，空隙多说明衔接不连贯。
 */
function scoreLinking(voice: VoiceActivity, groupCount: number): number {
  if (voice.voicedFrames < 3) return 0
  const segmentFit = clamp01(
    1 - Math.abs(voice.segmentCount - Math.max(1, groupCount)) / Math.max(1, groupCount),
  )
  const continuity = clamp01((voice.activeRatio - 0.35) / 0.45)
  const pause = clamp01(1 - Math.max(0, voice.pauseRatio - 0.1) / 0.35)
  return clamp01(segmentFit * 0.45 + continuity * 0.35 + pause * 0.2)
}

/** 意群读法：发声段数与意群数匹配 + 每个意群的词是否被清晰读出 */
function scoreThoughtGroups(
  voice: VoiceActivity,
  groups: { text: string }[],
  recognized: boolean,
  recognizedText: string,
): number {
  if (voice.voicedFrames < 3 || groups.length === 0) return 0
  const fit = clamp01(
    1 - Math.abs(voice.segmentCount - groups.length) / Math.max(1, groups.length),
  )
  const pause = clamp01(1 - Math.max(0, voice.pauseRatio - 0.18) / 0.3)

  if (!recognized) {
    return clamp01(fit * 0.6 + pause * 0.4)
  }

  const heard = normalizeWords(recognizedText)
  const coverage =
    groups.reduce((sum, group) => {
      const words = normalizeWords(group.text)
      if (words.length === 0) return sum + 1
      const hit = words.filter((w) => heard.includes(w)).length
      return sum + hit / words.length
    }, 0) / groups.length

  return clamp01(fit * 0.4 + coverage * 0.45 + pause * 0.15)
}

/**
 * 综合分权重：准确度 30、流利度 20、重读弱读 20、连读 20、意群 10。
 * 准确度不可用或目标为单词时，把不适用项剔除后按剩余权重归一化。
 */
function computeOverall(input: {
  accuracy: number | null
  fluency: number
  stress: number
  linking: number
  thoughtGroups: number
  isSentence: boolean
}): number {
  const { accuracy, fluency, stress, linking, thoughtGroups, isSentence } = input
  let value: number
  if (!isSentence) {
    // 单词没有连读与意群，权重按准确度 30 / 流利 20 / 重读弱读 20 归一化
    value =
      accuracy === null
        ? ((fluency * 20 + stress * 20) / 40) * 100
        : ((accuracy * 30 + fluency * 20 + stress * 20) / 70) * 100
  } else if (accuracy === null) {
    value = ((fluency * 20 + stress * 20 + linking * 20 + thoughtGroups * 10) / 70) * 100
  } else {
    value = accuracy * 30 + fluency * 20 + stress * 20 + linking * 20 + thoughtGroups * 10
  }
  return Math.min(99, Math.max(0, Math.round(value)))
}

/**
 * 准确度来源评估：
 * - 识别成功：整体文本相似度（有标准音频时叠加波形相关性）
 * - 识别运行但无文本：有声给 0.5 中性分，无声 0 分
 * - 浏览器不支持识别：null（无法判断内容，不参与计分）
 */
async function scoreAccuracy(
  options: ScoreOptions,
  userRms: number[],
  voice: VoiceActivity,
): Promise<{ accuracy: number | null; recognizedText: string }> {
  const heard = options.recognition?.transcript?.trim() ?? ''
  const voiceDetected = voice.peak >= 0.01 && voice.voicedFrames >= 3

  if (options.recognition === undefined) {
    return { accuracy: null, recognizedText: heard }
  }

  if (!heard) {
    // 识别不到文本（国内网络被墙）：用声学特征估算准确度
    // 不再固定 0.5，而是根据语音清晰度、时长匹配度给更合理的分
    if (!voiceDetected) return { accuracy: 0, recognizedText: '' }
    const syllables = estimateSyllables(options.targetText)
    const expectedSec = syllables * 0.22
    const durRatio = voice.voicedDurationSec / Math.max(expectedSec, 0.2)
    // 时长在合理范围内（0.5x ~ 2x）给高分，偏离给低分
    const durationScore = clamp01(1 - Math.abs(Math.log2(Math.max(durRatio, 0.1))) / 3)
    // 语音能量充足说明读得清晰
    const energyScore = clamp01(voice.peak / 0.15)
    const estimated = clamp01(0.4 + durationScore * 0.35 + energyScore * 0.25)
    return { accuracy: estimated, recognizedText: '' }
  }

  const alts = [heard, ...(options.recognition?.alternatives ?? [])]
  const similarity = Math.max(...alts.map((t) => textSimilarity(options.targetText, t)))

  const waveformScore = options.standardAudioUrl
    ? await compareWithStandard(options.standardAudioUrl, userRms)
    : null

  // Web Speech API 的 confidence 经常返回 0，不能用作惩罚乘数
  const combined =
    waveformScore === null ? similarity : similarity * 0.8 + waveformScore * 0.2

  return { accuracy: clamp01(combined), recognizedText: heard }
}

/** 与标准音频对比：去静音、归一化、允许小幅位移对齐后的包络相关性 */
async function compareWithStandard(url: string, userRms: number[]): Promise<number | null> {
  try {
    const standardBuffer = await fetchAudioBuffer(url)
    const stdRms = computeRMS(standardBuffer, RMS_WINDOW)
    const u = trimAndNormalize(userRms)
    const s = trimAndNormalize(stdRms)
    if (u.length < 5 || s.length < 5) return null
    const u100 = resample(u, 100)
    const s100 = resample(s, 100)
    let best = -1
    for (let shift = -12; shift <= 12; shift++) {
      best = Math.max(best, averageCorrelation(shiftArray(u100, shift), s100))
    }
    return clamp01((best + 0.3) / 1.3)
  } catch {
    return null
  }
}

function trimAndNormalize(rms: number[]): number[] {
  const peak = Math.max(...rms, 0)
  if (peak <= 0) return rms
  const threshold = peak * 0.12
  const first = rms.findIndex((v) => v >= threshold)
  if (first === -1) return rms
  let last = rms.length - 1
  while (last > first && rms[last] < threshold) last--
  const slice = rms.slice(first, last + 1)
  const max = Math.max(...slice, 1e-6)
  return slice.map((v) => v / max)
}

function shiftArray(arr: number[], shift: number): number[] {
  if (shift === 0) return arr
  const out = new Array<number>(arr.length).fill(0)
  for (let i = 0; i < arr.length; i++) {
    const j = i + shift
    if (j >= 0 && j < arr.length) out[j] = arr[i]
  }
  return out
}

/** 目标文本与识别文本的相似度：词边界包含 > 词级编辑距离 > 字符级编辑距离 > 关键词覆盖 */
function textSimilarity(target: string, heard: string): number {
  const t = normalizeWords(target)
  const h = normalizeWords(heard)
  if (t.length === 0 || h.length === 0) return 0
  if (h.join(' ').includes(t.join(' '))) return 1

  const charSim =
    1 - levenshtein([...t.join(' ')], [...h.join(' ')]) / Math.max(t.join(' ').length, h.join(' ').length)
  const wordSim = 1 - levenshtein(t, h) / Math.max(t.length, h.length)
  const covered = t.filter((w) =>
    h.some((hw) => hw === w || (w.length >= 4 && (hw.includes(w) || w.includes(hw)))),
  ).length
  const coverage = covered / t.length
  return Math.max(charSim * 0.85, wordSim, coverage)
}

/** 英文数字词 → 阿拉伯数字，避免"12"与"twelve"被判成不同词 */
const NUMBER_WORD_MAP: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100,
}

const ORDINAL_WORD_MAP: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
  eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
  fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18,
  nineteenth: 19, twentieth: 20,
}

/** 统一数字写法：twelve / 12 → 12，first / 1st → 1th */
function canonicalNumber(token: string): string {
  const numericOrdinal = token.match(/^(\d+)(?:st|nd|rd|th)$/)
  if (numericOrdinal) return `${Number(numericOrdinal[1])}th`
  if (/^\d+$/.test(token)) return token
  const ordinal = ORDINAL_WORD_MAP[token]
  if (ordinal !== undefined) return `${ordinal}th`
  const numeric = NUMBER_WORD_MAP[token]
  if (numeric !== undefined) return String(numeric)
  return token
}

function normalizeWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(canonicalNumber)
}

/** 估算音节数：单词按元音组计数，句子按词数估算 */
function estimateSyllables(text: string): number {
  const words = normalizeWords(text)
  if (words.length === 0) return 1
  if (words.length > 1) return Math.max(1, Math.round(words.length * 1.2))
  const groups = words[0].replace(/e$/, '').match(/[aeiouy]+/g)
  return Math.max(1, groups ? groups.length : 1)
}

function levenshtein<T>(a: T[], b: T[]): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = cur
  }
  return prev[n]
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function starsFromScore(score: number): number {
  return Math.min(5, Math.max(1, Math.round(score / 20)))
}
