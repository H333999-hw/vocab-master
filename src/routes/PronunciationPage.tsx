import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import {
  addPronunciationRecord,
  cleanupOldRecords,
  deletePronunciationRecord,
  getPronunciationRecords,
} from '@/lib/db'
import { lookupWord } from '@/lib/dictionary'
import { scorePronunciation, type ScoreDiagnostics } from '@/lib/scorer'
import { blobToAudioBuffer, createRecorderState, getAudioContext, playAudioUrl, speakEnglish, startRecording, stopRecording } from '@/lib/audio'
import {
  createRecognizer,
  isSpeechRecognitionSupported,
  type SpeechRecognitionResult,
  type SpeechRecognizer,
} from '@/lib/speech'

import { generateId } from '@/lib/utils'
import { useAppStore } from '@/store/appStore'
import type { PronunciationRecord, WordEntry } from '@/types'
import { Mic, MicOff, Play, Star, Trash2, Volume2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { useVocab } from '@/hooks/useVocab'

export default function PronunciationPage() {
  const { toast } = useToast()
  const accent = useAppStore((s) => s.accent)
  const { vocabItems } = useVocab()
  const [selectedWord, setSelectedWord] = useState<WordEntry | null>(null)
  const [search, setSearch] = useState('')
  const [records, setRecords] = useState<PronunciationRecord[]>([])
  const [recording, setRecording] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [scoreWarning, setScoreWarning] = useState<string | null>(null)
  const [micLive, setMicLive] = useState(false)
  const recorderRef = useRef(createRecorderState())
  const recognizerRef = useRef<SpeechRecognizer | null>(null)
  const recognitionResolveRef = useRef<((r: SpeechRecognitionResult | null) => void) | null>(null)
  const recognitionResultRef = useRef<SpeechRecognitionResult | null | undefined>(undefined)
  const [livePeaks, setLivePeaks] = useState<number[]>([])
  const speechSupported = isSpeechRecognitionSupported()
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animationRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (selectedWord) {
      void loadRecords(selectedWord.id)
    }
  }, [selectedWord])

  useEffect(() => {
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
    }
  }, [])

  async function loadRecords(wordId: string) {
    const data = await getPronunciationRecords(wordId)
    setRecords(data)
  }

  async function handleSearch() {
    if (!search.trim()) return
    const word = await lookupWord(search.trim())
    if (word) {
      setSelectedWord(word)
      setSearch('')
    } else {
      toast('未找到该单词', 'error')
    }
  }

  function playStandard() {
    if (!selectedWord) return
    const url = accent === 'us' ? selectedWord.audioUsUrl : selectedWord.audioUkUrl
    if (url) {
      void playAudioUrl(url)
    } else {
      speakEnglish(selectedWord.word, accent === 'us' ? 'us' : 'uk')
    }
  }

  async function start() {
    if (!selectedWord) return
    try {
      recorderRef.current = createRecorderState()
      await startRecording(recorderRef.current)
      setRecording(true)
      setScoreWarning(null)
      startVisualizer()
      // 延迟 300ms 启动识别：让麦克风和识别器完成初始化，避免首音节被吃掉
      setTimeout(() => startRecognition(), 300)
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法开始录音', 'error')
    }
  }

  /** 与录音并行启动语音识别（Chrome/Edge），用于发音准确度评估 */
  function startRecognition() {
    try {
      recognizerRef.current?.abort()
      const recognizer = createRecognizer(accent === 'us' ? 'en-US' : 'en-GB')
      if (!recognizer) return
      recognitionResultRef.current = undefined
      const alternatives: string[] = []
      const collected: string[] = []
      let settled = false
      const finish = (result: SpeechRecognitionResult | null) => {
        if (settled) return
        settled = true
        recognitionResultRef.current = result
        recognitionResolveRef.current?.(result)
        recognitionResolveRef.current = null
      }
      // 收集 final 和 interim 结果，避免手机端说得快时拿不到文本
      recognizer.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const text = result[0]?.transcript?.trim()
          if (!text) continue
          if (result.isFinal) {
            collected.push(text)
            alternatives.push(text)
          }
        }
        const best = event.results[event.results.length - 1]?.[0]
        if (best?.transcript) {
          finish({
            transcript: best.transcript.trim(),
            confidence: best.confidence ?? 0,
            alternatives,
          })
        }
      }
      // 识别出错时用已收集的文本
      recognizer.onerror = () => {
        const joined = collected.join(' ').trim()
        finish(
          joined
            ? { transcript: joined, confidence: 0, alternatives: collected }
            : null,
        )
      }
      recognizer.onend = () => {
        const joined = collected.join(' ').trim()
        finish(
          joined
            ? { transcript: joined, confidence: 0, alternatives: collected }
            : null,
        )
      }
      recognizer.start()
      recognizerRef.current = recognizer
    } catch {
      recognizerRef.current = null
    }
  }

  /** 结束识别并等待结果（最多 3 秒） */
  function stopRecognition(): Promise<SpeechRecognitionResult | null> {
    return new Promise((resolve) => {
      if (recognitionResultRef.current !== undefined) {
        recognizerRef.current = null
        resolve(recognitionResultRef.current)
        return
      }
      const recognizer = recognizerRef.current
      recognizerRef.current = null
      if (!recognizer) {
        resolve(null)
        return
      }
      const timer = setTimeout(() => resolve(null), 3000)
      recognitionResolveRef.current = (r) => {
        clearTimeout(timer)
        resolve(r)
      }
      try {
        recognizer.stop()
      } catch {
        clearTimeout(timer)
        resolve(null)
      }
    })
  }

  async function stop() {
    try {
      const blob = await stopRecording(recorderRef.current)
      setRecording(false)
      stopVisualizer()
      setAnalyzing(true)
      const recognition = speechSupported ? await stopRecognition() : undefined
      const audioUrl = accent === 'us' ? selectedWord?.audioUsUrl : selectedWord?.audioUkUrl
      const { scores, waveformPeaks, diagnostics } = await scorePronunciation(blob, {
        targetText: selectedWord!.word,
        recognition,
        standardAudioUrl: audioUrl ?? undefined,
      })
      console.log('[发音评分诊断]', diagnostics, scores)
      setScoreWarning(buildScoreWarning(diagnostics, speechSupported))
      const record: PronunciationRecord = {
        id: generateId(),
        wordId: selectedWord!.id,
        createdAt: Date.now(),
        audioBlob: blob,
        durationSec: blob.size > 0 ? await getBlobDuration(blob) : 0,
        scores,
        waveformPeaks,
      }
      await addPronunciationRecord(record)
      await cleanupOldRecords(50)
      await loadRecords(selectedWord!.id)
      setAnalyzing(false)
      toast(`评分：${scores.overall} 分`, scores.overall >= 60 ? 'success' : 'warning')
    } catch (error) {
      setAnalyzing(false)
      toast(error instanceof Error ? error.message : '录音处理失败', 'error')
    }
  }

  function startVisualizer() {
    try {
      const ctx = getAudioContext()
      void ctx.resume()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      analyserRef.current = analyser
      const source = ctx.createMediaStreamSource(recorderRef.current.stream!)
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      const startedAt = performance.now()
      let hasSignal = false
      let lastLive = false
      const update = () => {
        analyser.getByteFrequencyData(dataArray)
        let max = 0
        for (let i = 0; i < 60; i++) if (dataArray[i] > max) max = dataArray[i]
        const level = max / 255
        setLivePeaks(Array.from(dataArray.slice(0, 50)).map((v) => v / 255))
        if (level > 0.08) hasSignal = true
        // 录音 1.5 秒后仍无任何输入信号 → 提示麦克风无声音
        const live = hasSignal || performance.now() - startedAt < 1500
        if (live !== lastLive) {
          lastLive = live
          setMicLive(live)
        }
        animationRef.current = requestAnimationFrame(update)
      }
      update()
    } catch {
      // visualizer not critical
    }
  }

  function stopVisualizer() {
    if (animationRef.current) cancelAnimationFrame(animationRef.current)
    setLivePeaks([])
    setMicLive(false)
  }

  async function removeRecord(id: string) {
    await deletePronunciationRecord(id)
    if (selectedWord) await loadRecords(selectedWord.id)
    toast('已删除', 'info')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">发音练习</h1>
        <p className="mt-1 text-sm text-slate-500">录制你的发音，与标准发音对比并获得反馈</p>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="输入要练习的单词"
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <Button onClick={handleSearch}>搜索</Button>
          </div>
          {vocabItems.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">或从我的单词表选择</p>
              <div className="flex flex-wrap gap-2">
                {vocabItems.slice(0, 10).map((item) => (
                  <button
                    key={item.wordId}
                    onClick={async () => {
                      const word = await lookupWord(item.wordId)
                      if (word) setSelectedWord(word)
                    }}
                    className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 hover:bg-primary-100 hover:text-primary-700"
                  >
                    {item.wordId}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedWord ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-2xl">{selectedWord.word}</CardTitle>
                  <p className="mt-1 font-mono text-slate-500">
                    {accent === 'us' ? selectedWord.ipaUs : selectedWord.ipaUk}
                  </p>
                </div>
                <Button variant="outline" onClick={playStandard} className="gap-1.5">
                  <Volume2 className="h-4 w-4" />
                  播放标准发音
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-col items-center gap-4 rounded-xl bg-slate-50 p-6">
                <Waveform peaks={livePeaks.length > 0 ? livePeaks : new Array(50).fill(0)} />
                <div className="flex gap-3">
                  {!recording ? (
                    <Button onClick={start} className="gap-2" size="lg">
                      <Mic className="h-5 w-5" />
                      开始录音
                    </Button>
                  ) : (
                    <Button onClick={stop} variant="danger" className="gap-2" size="lg">
                      <MicOff className="h-5 w-5" />
                      结束录音
                    </Button>
                  )}
                </div>
                {analyzing && (
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <LoadingSpinner size="sm" />
                    正在分析发音……
                  </div>
                )}
                {recording && !analyzing && (
                  <p className={`text-xs font-medium ${micLive ? 'text-emerald-600' : 'text-red-600'}`}>
                    {micLive
                      ? '● 正在聆听，请清晰说出单词'
                      : '● 未检测到麦克风声音：请检查浏览器地址栏的麦克风权限、确认麦克风未被静音/占用，或靠近麦克风说话'}
                  </p>
                )}
                {!speechSupported && (
                  <p className="max-w-md text-center text-xs text-amber-600">
                    当前浏览器不支持语音识别，准确度评分仅基于声学特征。建议使用 Chrome 或 Edge 浏览器获得完整评分。
                  </p>
                )}
                {scoreWarning && !analyzing && (
                  <p className="max-w-md rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-700">
                    {scoreWarning}
                  </p>
                )}
              </div>

              {records.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-semibold text-slate-900">历史录音</h3>
                  {records.map((record) => (
                    <RecordItem
                      key={record.id}
                      record={record}
                      onDelete={() => removeRecord(record.id)}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={<Mic className="h-10 w-10" />}
          title="选择要练习的单词"
          description="搜索单词或从单词表中选择，开始发音练习。"
        />
      )}
    </div>
  )
}

function Waveform({ peaks }: { peaks: number[] }) {
  return (
    <div className="flex h-24 w-full items-center justify-center gap-[2px] rounded-lg bg-slate-100 px-4">
      {peaks.map((peak, i) => (
        <div
          key={i}
          className="w-1 rounded-full bg-primary-500 transition-all duration-75"
          style={{ height: `${Math.max(4, peak * 100)}%` }}
        />
      ))}
    </div>
  )
}

function RecordItem({ record, onDelete }: { record: PronunciationRecord; onDelete: () => void }) {
  const [playing, setPlaying] = useState(false)

  async function play() {
    if (!record.audioBlob) return
    const url = URL.createObjectURL(record.audioBlob)
    const audio = new Audio(url)
    audio.onended = () => {
      setPlaying(false)
      URL.revokeObjectURL(url)
    }
    setPlaying(true)
    await audio.play()
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-primary-600">{record.scores.overall}</span>
            <div className="flex">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`h-4 w-4 ${i < Math.round(record.scores.overall / 20) ? 'fill-yellow-400 text-yellow-400' : 'text-slate-300'}`}
                />
              ))}
            </div>
            <span className="text-xs text-slate-400">
              {new Date(record.createdAt).toLocaleString('zh-CN')}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-600">
            <div>准确度 {record.scores.accuracy ?? '—'}</div>
            <div>流利度 {record.scores.fluency}</div>
            <div>重音 {record.scores.stress}</div>
          </div>
          {record.scores.recognizedText && (
            <p className="mt-1 text-xs text-slate-400">
              识别到：<span className="text-slate-600">{record.scores.recognizedText}</span>
            </p>
          )}
          <div className="mt-2 h-12">
            <Waveform peaks={record.waveformPeaks.length > 0 ? record.waveformPeaks : new Array(50).fill(0)} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={play} disabled={playing || !record.audioBlob} className="gap-1.5">
            <Play className="h-4 w-4" />
            播放
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDelete}
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </motion.div>
  )
}

async function getBlobDuration(blob: Blob): Promise<number> {
  try {
    const buffer = await blobToAudioBuffer(blob)
    return buffer.duration
  } catch {
    return 0
  }
}

/** 根据评分诊断生成分数异常的可解释提示 */
function buildScoreWarning(diag: ScoreDiagnostics, speechSupported: boolean): string | null {
  if (!diag.voiceDetected) {
    return '未检测到语音：录音时请观察上方波形是否随你的声音跳动——若波形不动，说明麦克风未收到声音，请检查麦克风权限/设备，或靠近麦克风后重新录制（时长 1 秒以上）。'
  }
  if (speechSupported && diag.recognitionAttempted && !diag.recognized) {
    return '已录到语音，但语音识别未返回结果，准确度无法评估。Chrome 国内网络无法连接 Google 语音服务，请改用 Edge 浏览器（推荐）或开启代理后重试。'
  }
  if (!speechSupported) {
    return '当前浏览器不支持语音识别，准确度仅供参考。推荐使用 Edge 或 Chrome 获得完整评分。'
  }
  return null
}
