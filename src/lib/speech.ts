// Web Speech API（语音识别）最小封装
// Chrome / Edge / Android Chrome 支持 webkitSpeechRecognition；Safari 14.1+ 部分支持；Firefox 不支持

export interface SpeechRecognitionResult {
  /** 识别出的最可能文本 */
  transcript: string
  /** 置信度 0-1（部分浏览器恒返回 0） */
  confidence: number
  /** 全部候选文本 */
  alternatives: string[]
}

interface RecognitionAlternative {
  transcript: string
  confidence: number
}

interface RecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: RecognitionAlternative
}

interface RecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: RecognitionResultLike
  }
}

export interface SpeechRecognizer {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: RecognitionEventLike) => void) | null
  onend: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  start(): void
  stop(): void
  abort(): void
}

type SpeechRecognitionCtor = new () => SpeechRecognizer

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechRecognitionSupported(): boolean {
  return getCtor() !== null
}

/**
 * 创建语音识别器。continuous=false 适合单词，true 适合长句。
 * 返回 null 表示当前浏览器不支持。
 */
export function createRecognizer(lang: string, continuous = false): SpeechRecognizer | null {
  const Ctor = getCtor()
  if (!Ctor) return null
  const recognizer = new Ctor()
  recognizer.lang = lang
  recognizer.continuous = continuous
  // 启用 interimResults：手机端 Chrome 要等说完才返回 final，
  // 启用部分结果可以尽早拿到文本，避免说得快时完全拿不到结果
  recognizer.interimResults = true
  recognizer.maxAlternatives = 5
  return recognizer
}
