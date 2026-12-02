import { generateId } from '@/lib/utils'

let audioCtx: AudioContext | null = null

export function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

export async function playAudioUrl(url: string): Promise<void> {
  // 不设 crossOrigin，避免跨域 MP3 被 CORS 拦截（手机端常见问题）
  const audio = new Audio(url)
  await audio.play()
}

/** 缓存的英文 voice 列表，解决 Android/MIUI 上 getVoices() 首次返回空的问题 */
let cachedVoices: SpeechSynthesisVoice[] = []

function refreshVoices(): void {
  if (!('speechSynthesis' in window)) return
  cachedVoices = window.speechSynthesis.getVoices()
}

// 初始化：页面加载后立即获取一次，并监听异步加载完成事件
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices()
  window.speechSynthesis.onvoiceschanged = () => refreshVoices()
}

/**
 * 用语音合成朗读英文文本。
 * 针对 Android/MIUI（红米K40 等）做了兼容：
 * - getVoices() 首次返回空时，延迟重试直到拿到英文 voice
 * - 显式选择 en-US / en-GB voice，避免用中文 voice 读英文发不出声
 */
export function speakEnglish(text: string, accent: 'us' | 'uk' = 'us'): void {
  if (!text || !('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  synth.cancel()

  const matchLang = accent === 'us' ? 'en-US' : 'en-GB'

  const doSpeak = () => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = matchLang
    u.rate = 0.85
    // 优先精确匹配，其次任意英文，最后不设 voice 让浏览器自选
    const voice = cachedVoices.find((v) => v.lang === matchLang)
      || cachedVoices.find((v) => v.lang.startsWith('en'))
    if (voice) u.voice = voice
    synth.speak(u)
  }

  // 如果 voice 列表还没加载好（Android 首次调用常见问题），先刷新再 speak
  if (cachedVoices.length === 0) {
    refreshVoices()
    // 给浏览器一点时间加载 voice，然后朗读
    setTimeout(doSpeak, 100)
  } else {
    doSpeak()
  }
}

export async function fetchAudioBuffer(url: string): Promise<AudioBuffer> {
  const ctx = getAudioContext()
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Failed to fetch audio: ${response.status}`)
  const arrayBuffer = await response.arrayBuffer()
  return ctx.decodeAudioData(arrayBuffer)
}

export async function blobToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const ctx = getAudioContext()
  const arrayBuffer = await blob.arrayBuffer()
  return ctx.decodeAudioData(arrayBuffer)
}

export async function fileToAudioBuffer(file: File | Blob): Promise<AudioBuffer> {
  return blobToAudioBuffer(file)
}

export function computeWaveformPeaks(buffer: AudioBuffer, samples = 100): number[] {
  const channel = buffer.getChannelData(0)
  const blockSize = Math.floor(channel.length / samples)
  const peaks: number[] = []
  for (let i = 0; i < samples; i++) {
    const start = i * blockSize
    let sum = 0
    for (let j = 0; j < blockSize; j++) {
      sum += Math.abs(channel[start + j] || 0)
    }
    peaks.push(sum / blockSize)
  }
  const max = Math.max(...peaks, 0.001)
  return peaks.map((p) => p / max)
}

export function computeRMS(buffer: AudioBuffer, windowSize = 1024): number[] {
  const channel = buffer.getChannelData(0)
  const rms: number[] = []
  for (let i = 0; i < channel.length; i += windowSize) {
    let sum = 0
    for (let j = 0; j < windowSize && i + j < channel.length; j++) {
      const sample = channel[i + j]
      sum += sample * sample
    }
    rms.push(Math.sqrt(sum / Math.min(windowSize, channel.length - i)))
  }
  return rms
}

export function detectSilenceRatios(rms: number[], threshold = 0.01): number {
  if (rms.length === 0) return 0
  const silentFrames = rms.filter((v) => v < threshold).length
  return silentFrames / rms.length
}

export function findPeakPositions(rms: number[]): number[] {
  const peaks: number[] = []
  for (let i = 1; i < rms.length - 1; i++) {
    if (rms[i] > rms[i - 1] && rms[i] > rms[i + 1] && rms[i] > 0.05) {
      peaks.push(i)
    }
  }
  return peaks
}

export function averageCorrelation(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  if (len === 0) return 0
  const meanA = a.slice(0, len).reduce((s, v) => s + v, 0) / len
  const meanB = b.slice(0, len).reduce((s, v) => s + v, 0) / len
  let num = 0
  let denA = 0
  let denB = 0
  for (let i = 0; i < len; i++) {
    const da = a[i] - meanA
    const db = b[i] - meanB
    num += da * db
    denA += da * da
    denB += db * db
  }
  const denom = Math.sqrt(denA * denB)
  return denom === 0 ? 0 : num / denom
}

export function resample(values: number[], targetLength: number): number[] {
  if (values.length === 0) return new Array(targetLength).fill(0)
  if (values.length === targetLength) return values
  const result: number[] = []
  const step = (values.length - 1) / (targetLength - 1)
  for (let i = 0; i < targetLength; i++) {
    const pos = i * step
    const lower = Math.floor(pos)
    const upper = Math.ceil(pos)
    const ratio = pos - lower
    if (upper >= values.length) {
      result.push(values[values.length - 1])
    } else {
      result.push(values[lower] * (1 - ratio) + values[upper] * ratio)
    }
  }
  return result
}

export interface RecorderState {
  isRecording: boolean
  mediaRecorder: MediaRecorder | null
  chunks: Blob[]
  stream: MediaStream | null
  /** 实际送入 MediaRecorder 的流（启用降噪时为处理后的流） */
  recordStream: MediaStream | null
  /** 降噪处理链节点，停止录音时断开 */
  audioNodes: AudioNode[]
  startTime: number
}

export function createRecorderState(): RecorderState {
  return {
    isRecording: false,
    mediaRecorder: null,
    chunks: [],
    stream: null,
    recordStream: null,
    audioNodes: [],
    startTime: 0,
  }
}

/** 把 getUserMedia 的错误转成可读的中文提示 */
function describeMicError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '麦克风权限被拒绝。请点击浏览器地址栏左侧的锁形/权限图标，允许麦克风后重试。'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return '未检测到麦克风设备，请确认电脑/手机已连接可用的麦克风。'
    case 'NotReadableError':
    case 'TrackStartError':
      return '麦克风被其他应用占用（如会议软件），请关闭后重试。'
    case 'AbortError':
      return '麦克风启动失败，请重试或刷新页面。'
    default:
      return '无法访问麦克风，请检查设备与浏览器权限设置。'
  }
}

export interface RecordOptions {
  /** 是否启用本地降噪滤波（默认开启） */
  denoise?: boolean
}

export async function startRecording(
  state: RecorderState,
  onDataAvailable?: (blob: Blob) => void,
  options: RecordOptions = {},
): Promise<void> {
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    throw new Error(
      window.isSecureContext === false
        ? '当前环境不是安全上下文（需要 HTTPS 或 localhost），无法录音。'
        : '你的浏览器不支持录音（MediaRecorder），请使用最新版 Edge 或 Chrome。',
    )
  }

  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
  } catch (error) {
    // 部分设备不支持带约束的请求，回退到最简单的音频采集
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (fallbackError) {
      throw new Error(describeMicError(fallbackError))
    }
    void error
  }
  state.stream = stream

  // 本地降噪滤波：高通去除低频嗡嗡声，低通抑制高频嘶声；
  // 不做动态压缩，避免削弱重音起伏影响评分。
  let recordStream = stream
  const nodes: AudioNode[] = []
  if (options.denoise ?? true) {
    try {
      const ctx = getAudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const highpass = ctx.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.value = 80
      highpass.Q.value = 0.7
      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 8000
      lowpass.Q.value = 0.7
      const destination = ctx.createMediaStreamDestination()
      source.connect(highpass)
      highpass.connect(lowpass)
      lowpass.connect(destination)
      nodes.push(source, highpass, lowpass, destination)
      recordStream = destination.stream
    } catch (error) {
      console.warn('本地降噪处理链初始化失败，改用原始麦克风音频:', error)
    }
  }
  state.recordStream = recordStream
  state.audioNodes = nodes

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : 'audio/mp4'

  const mediaRecorder = new MediaRecorder(recordStream, { mimeType })
  state.mediaRecorder = mediaRecorder
  state.chunks = []
  state.startTime = Date.now()
  state.isRecording = true

  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      state.chunks.push(event.data)
      onDataAvailable?.(event.data)
    }
  }

  mediaRecorder.start(100)
}

export function stopRecording(state: RecorderState): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (!state.mediaRecorder) {
      reject(new Error('No active recording'))
      return
    }

    state.mediaRecorder.onstop = () => {
      const mimeType = state.mediaRecorder?.mimeType || 'audio/webm'
      const blob = new Blob(state.chunks, { type: mimeType })
      state.stream?.getTracks().forEach((track) => track.stop())
      state.recordStream?.getTracks().forEach((track) => track.stop())
      state.audioNodes.forEach((node) => node.disconnect())
      state.audioNodes = []
      state.recordStream = null
      state.isRecording = false
      state.mediaRecorder = null
      state.stream = null
      resolve(blob)
    }

    state.mediaRecorder.onerror = (event) => {
      reject(new Error(`Recording error: ${event}`))
    }

    state.mediaRecorder.stop()
  })
}

export function generateStandardAudio(word: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(word)
    utterance.lang = 'en-US'
    utterance.rate = 0.9

    const synth = window.speechSynthesis
    if (!synth) {
      reject(new Error('Speech synthesis not supported'))
      return
    }

    // Some browsers require a user gesture; attempt to speak and capture via MediaRecorder is complex.
    // Return a dummy silent blob as fallback.
    resolve(new Blob([], { type: 'audio/wav' }))
  })
}

export function generateIdForAudio(): string {
  return generateId()
}
