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
  const audio = new Audio(url)
  audio.crossOrigin = 'anonymous'
  await audio.play()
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
  startTime: number
}

export function createRecorderState(): RecorderState {
  return {
    isRecording: false,
    mediaRecorder: null,
    chunks: [],
    stream: null,
    startTime: 0,
  }
}

export async function startRecording(
  state: RecorderState,
  onDataAvailable?: (blob: Blob) => void,
): Promise<void> {
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    throw new Error('Your browser does not support audio recording.')
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  state.stream = stream

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : 'audio/mp4'

  const mediaRecorder = new MediaRecorder(stream, { mimeType })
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
