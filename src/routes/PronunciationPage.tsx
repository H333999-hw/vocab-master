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
import { scorePronunciation } from '@/lib/scorer'
import { blobToAudioBuffer, createRecorderState, playAudioUrl, startRecording, stopRecording } from '@/lib/audio'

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
  const recorderRef = useRef(createRecorderState())
  const [livePeaks, setLivePeaks] = useState<number[]>([])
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
      const u = new SpeechSynthesisUtterance(selectedWord.word)
      u.lang = accent === 'us' ? 'en-US' : 'en-GB'
      window.speechSynthesis.speak(u)
    }
  }

  async function start() {
    if (!selectedWord) return
    try {
      recorderRef.current = createRecorderState()
      await startRecording(recorderRef.current)
      setRecording(true)
      startVisualizer()
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法开始录音', 'error')
    }
  }

  async function stop() {
    try {
      const blob = await stopRecording(recorderRef.current)
      setRecording(false)
      stopVisualizer()
      setAnalyzing(true)
      const audioUrl = accent === 'us' ? selectedWord?.audioUsUrl : selectedWord?.audioUkUrl
      const { scores, waveformPeaks } = await scorePronunciation(blob, audioUrl)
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
      const ctx = new AudioContext()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      analyserRef.current = analyser
      const source = ctx.createMediaStreamSource(recorderRef.current.stream!)
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      const update = () => {
        analyser.getByteFrequencyData(dataArray)
        const peaks = Array.from(dataArray.slice(0, 50)).map((v) => v / 255)
        setLivePeaks(peaks)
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
            <div>准确度 {record.scores.accuracy}</div>
            <div>流利度 {record.scores.fluency}</div>
            <div>重音 {record.scores.stress}</div>
          </div>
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
