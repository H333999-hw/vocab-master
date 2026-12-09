import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { PronunciationGuideCard } from '@/components/PronunciationGuideCard'
import {
  createRecorderState,
  speakEnglish,
  startRecording,
  stopRecording,
} from '@/lib/audio'
import { scorePronunciation, alignHeardWords, type ScoreDetails } from '@/lib/scorer'
import {
  exportTeachingToPDF,
  exportTeachingToWord,
  grammarLessonToDoc,
} from '@/lib/exportTeaching'
import {
  createRecognizer,
  isSpeechRecognitionSupported,
  type SpeechRecognitionResult,
  type SpeechRecognizer,
} from '@/lib/speech'
import { grammarCategories } from '@/data/grammarLessons'
import { cn } from '@/lib/utils'
import { useTeacherStore } from '@/store/teacherStore'
import type { GrammarCategoryId, GrammarLesson, GrammarPractice } from '@/types'
import {
  ArrowLeft,
  ChevronDown,
  Clock,
  FileDown,
  FileText,
  Languages,
  ListChecks,
  MessageSquareText,
  Mic,
  MicOff,
  Scale,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'

type LangMode = 'zh' | 'en' | 'both'

const categoryMeta: Record<GrammarCategoryId, { icon: LucideIcon }> = {
  'tense-voice': { icon: Clock },
  clauses: { icon: ListChecks },
  subjunctive: { icon: Sparkles },
  agreement: { icon: Scale },
}

export default function TeacherGrammarPage() {
  const navigate = useNavigate()
  const { recordStudyTime } = useTeacherStore()
  const { toast } = useToast()
  const [activeCategory, setActiveCategory] = useState<GrammarCategoryId>(grammarCategories[0].id)
  const [selectedLessonId, setSelectedLessonId] = useState<string>(grammarCategories[0].lessons[0].id)
  const [langMode, setLangMode] = useState<LangMode>('both')

  useEffect(() => {
    const start = Date.now()
    const flush = () => {
      const minutes = Math.floor((Date.now() - start) / 60_000)
      if (minutes > 0) recordStudyTime(minutes)
    }
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [recordStudyTime])

  const currentCategory = useMemo(
    () => grammarCategories.find((c) => c.id === activeCategory) ?? grammarCategories[0],
    [activeCategory],
  )
  const selectedLesson = useMemo<GrammarLesson | undefined>(
    () => currentCategory.lessons.find((l) => l.id === selectedLessonId),
    [currentCategory, selectedLessonId],
  )

  function handleCategoryChange(id: GrammarCategoryId) {
    setActiveCategory(id)
    const cat = grammarCategories.find((c) => c.id === id)
    if (cat && cat.lessons.length > 0) setSelectedLessonId(cat.lessons[0].id)
  }

  async function handleExport(kind: 'pdf' | 'word') {
    if (!selectedLesson) return
    const doc = grammarLessonToDoc(selectedLesson, langMode)
    const name = `${selectedLesson.title}-${selectedLesson.titleEn}`
    try {
      if (kind === 'pdf') await exportTeachingToPDF(doc, `${name}.pdf`)
      else await exportTeachingToWord(doc, `${name}.docx`)
    } catch {
      toast('导出失败，请重试', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/teacher-phrases')} className="gap-1.5">
            <ArrowLeft className="h-4 w-4" />
            返回
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">语法知识点讲解</h1>
            <p className="mt-1 text-sm text-slate-500">
              时态语态 · 三大从句 · 虚拟语气 · 主谓一致 ｜ 中英文结合详解 + 口语练习
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleExport('pdf')}
            disabled={!selectedLesson}
            className="gap-1.5"
          >
            <FileText className="h-4 w-4" />
            下载 PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleExport('word')}
            disabled={!selectedLesson}
            className="gap-1.5"
          >
            <FileDown className="h-4 w-4" />
            下载 Word
          </Button>
          <LangModeSwitch value={langMode} onChange={setLangMode} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {grammarCategories.map((cat) => {
          const Icon = categoryMeta[cat.id].icon
          const active = activeCategory === cat.id
          return (
            <button
              key={cat.id}
              onClick={() => handleCategoryChange(cat.id)}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors',
                active ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              )}
            >
              <Icon className="h-4 w-4" />
              {langMode === 'en' ? cat.titleEn : cat.title}
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <LessonList
          category={currentCategory}
          selectedLessonId={selectedLessonId}
          langMode={langMode}
          onSelect={setSelectedLessonId}
        />
        <div className="min-w-0">
          {selectedLesson ? (
            <LessonDetail key={selectedLesson.id} lesson={selectedLesson} langMode={langMode} />
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-slate-500">请选择左侧知识点查看讲解</CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function LangModeSwitch({ value, onChange }: { value: LangMode; onChange: (v: LangMode) => void }) {
  const options: { key: LangMode; label: string }[] = [
    { key: 'both', label: '双语' },
    { key: 'zh', label: '中文' },
    { key: 'en', label: 'English' },
  ]
  return (
    <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
      {options.map((opt) => (
        <button
          key={opt.key}
          onClick={() => onChange(opt.key)}
          className={cn(
            'flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
            value === opt.key ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100',
          )}
        >
          <Languages className="h-3.5 w-3.5" />
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function LessonList({
  category,
  selectedLessonId,
  langMode,
  onSelect,
}: {
  category: (typeof grammarCategories)[number]
  selectedLessonId: string
  langMode: LangMode
  onSelect: (id: string) => void
}) {
  return (
    <Card className="lg:sticky lg:top-24 lg:self-start">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{langMode === 'en' ? category.titleEn : category.title}</CardTitle>
        <p className="text-xs text-slate-500">{category.description}</p>
      </CardHeader>
      <CardContent className="space-y-1 pt-0">
        {category.lessons.map((lesson) => {
          const active = lesson.id === selectedLessonId
          return (
            <button
              key={lesson.id}
              onClick={() => onSelect(lesson.id)}
              className={cn(
                'block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                active ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-50',
              )}
            >
              <span className={cn('block font-medium', active && 'text-primary-800')}>
                {langMode === 'en' ? lesson.titleEn : lesson.title}
              </span>
              <span className="mt-0.5 block text-xs text-slate-400 line-clamp-1">
                {langMode === 'en' ? lesson.summaryEn : lesson.summary}
              </span>
            </button>
          )
        })}
      </CardContent>
    </Card>
  )
}

function LessonDetail({ lesson, langMode }: { lesson: GrammarLesson; langMode: LangMode }) {
  const title = langMode === 'en' ? lesson.titleEn : lesson.title

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={lesson.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className="space-y-4"
      >
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{title}</Badge>
              {lesson.formula && (
                <code className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{lesson.formula}</code>
              )}
            </div>
            <CardTitle className="mt-2 text-xl text-slate-900">{title}</CardTitle>
            {langMode === 'both' && <p className="text-sm italic text-slate-400">{lesson.titleEn}</p>}
          </CardHeader>
        </Card>

        <div>
          <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-800">
            <MessageSquareText className="h-4 w-4 text-primary-600" />
            {langMode === 'en' ? 'Definition & Explanation' : '定义与讲解'}
            <span className="text-xs font-normal text-slate-400">
              {langMode === 'en' ? '· Tap a card to practice speaking' : '· 点击卡片即可口语练习'}
            </span>
          </h3>
          <div className="space-y-3">
            <PracticeCard
              sentence={{
                id: `${lesson.id}-summary`,
                en: lesson.summaryEn,
                zh: lesson.summary,
                hint: langMode === 'en' ? 'Definition' : '定义',
              }}
              index={1}
              langMode={langMode}
            />
            {lesson.explanation.map((pointZh, i) => (
              <PracticeCard
                key={`${lesson.id}-exp-${i}`}
                sentence={{
                  id: `${lesson.id}-exp-${i}`,
                  en: lesson.explanationEn[i],
                  zh: pointZh,
                  hint: `${langMode === 'en' ? 'Point' : '要点'} ${i + 1}`,
                }}
                index={i + 2}
                langMode={langMode}
              />
            ))}
          </div>
        </div>

        {lesson.mistakes && lesson.mistakes.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <XCircle className="h-4 w-4 text-rose-500" />
                {langMode === 'en' ? 'Common Mistakes' : '常见错误'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {lesson.mistakes.map((m, i) => (
                  <li key={i} className="flex gap-2 rounded-lg bg-rose-50 p-2.5 text-sm text-rose-800">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Mic className="h-4 w-4 text-primary-600" />
              {langMode === 'en' ? 'Speaking Practice' : '口语练习'}
            </CardTitle>
            <p className="text-xs text-slate-500">
              {langMode === 'en'
                ? 'Play the standard audio, then record and compare your pronunciation'
                : '点击播放听标准发音，再录音对比评分'}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {lesson.practice.map((sentence, i) => (
              <PracticeCard key={sentence.id} sentence={sentence} index={i + 1} langMode={langMode} />
            ))}
          </CardContent>
        </Card>
      </motion.div>
    </AnimatePresence>
  )
}

function speak(text: string) {
  speakEnglish(text, 'us')
}

function PracticeCard({
  sentence,
  index,
  langMode,
}: {
  sentence: GrammarPractice
  index: number
  langMode: LangMode
}) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [details, setDetails] = useState<ScoreDetails | null>(null)
  const [recognized, setRecognized] = useState<string | null>(null)
  const [userAudioUrl, setUserAudioUrl] = useState<string | null>(null)
  const recorderRef = useRef(createRecorderState())
  const recognizerRef = useRef<SpeechRecognizer | null>(null)
  const recognitionResolveRef = useRef<((r: SpeechRecognitionResult | null) => void) | null>(null)
  const recognitionResultRef = useRef<SpeechRecognitionResult | null | undefined>(undefined)
  const recognitionCollectedRef = useRef<string[]>([])
  const recognitionSettledRef = useRef(false)

  useEffect(() => {
    return () => {
      if (userAudioUrl) URL.revokeObjectURL(userAudioUrl)
    }
  }, [userAudioUrl])

  function playStandard() {
    speak(sentence.en)
  }

  function playUserRecording() {
    if (userAudioUrl) {
      const audio = new Audio(userAudioUrl)
      void audio.play()
    }
  }

  function startRecognition() {
    try {
      recognizerRef.current?.abort()
      const recognizer = createRecognizer('en-US', true)
      if (!recognizer) return
      recognitionResultRef.current = undefined
      recognitionCollectedRef.current = []
      recognitionSettledRef.current = false

      const finish = (result: SpeechRecognitionResult | null) => {
        if (recognitionSettledRef.current) return
        recognitionSettledRef.current = true
        recognitionResultRef.current = result
        recognitionResolveRef.current?.(result)
        recognitionResolveRef.current = null
      }

      // 收集 final 和 interim 结果：interim 保证快速时也有文本，final 保证精度
      recognizer.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const text = result[0]?.transcript?.trim()
          if (!text) continue
          if (result.isFinal) {
            recognitionCollectedRef.current.push(text)
          } else {
            // interim：用最后一段临时文本覆盖，避免重复累积
            const lastIdx = recognitionCollectedRef.current.length - 1
            // 简单去重：如果最后一段和当前 interim 前缀重叠则不追加
            const last = recognitionCollectedRef.current[lastIdx] ?? ''
            if (!last.includes(text) && !text.includes(last)) {
              recognitionCollectedRef.current.push(text)
            }
          }
        }
      }

      // 识别出错时不直接放弃：用已收集的文本作为结果
      recognizer.onerror = () => {
        const collected = recognitionCollectedRef.current.join(' ').trim()
        finish(
          collected
            ? { transcript: collected, confidence: 0, alternatives: recognitionCollectedRef.current }
            : null,
        )
      }
      recognizer.onend = () =>
        finish({
          transcript: recognitionCollectedRef.current.join(' ').trim(),
          confidence: 0,
          alternatives: recognitionCollectedRef.current,
        })
      recognizer.start()
      recognizerRef.current = recognizer
    } catch {
      recognizerRef.current = null
    }
  }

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
      // 手机端网络慢，给 8 秒让 onend 完成 finalize
      const timer = setTimeout(() => {
        const collected = recognitionCollectedRef.current.join(' ').trim()
        resolve(
          collected
            ? { transcript: collected, confidence: 0, alternatives: recognitionCollectedRef.current }
            : null,
        )
      }, 8000)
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

  async function start() {
    try {
      if (userAudioUrl) {
        URL.revokeObjectURL(userAudioUrl)
        setUserAudioUrl(null)
      }
      setRecognized(null)
      setDetails(null)
      recorderRef.current = createRecorderState()
      await startRecording(recorderRef.current, undefined, { denoise: true })
      setRecording(true)
      // 延迟 300ms 启动识别：让麦克风和识别器完成初始化，避免首音节被吃掉
      setTimeout(() => startRecognition(), 300)
    } catch (error) {
      console.error('Failed to start recording:', error)
      toast(error instanceof Error ? error.message : '无法开始录音', 'error')
    }
  }

  async function stop() {
    try {
      const blob = await stopRecording(recorderRef.current)
      setRecording(false)
      setAnalyzing(true)
      const url = URL.createObjectURL(blob)
      setUserAudioUrl(url)
      const recognition = isSpeechRecognitionSupported() ? await stopRecognition() : undefined
      const { scores, details: scoreDetails } = await scorePronunciation(blob, {
        targetText: sentence.en,
        recognition,
      })
      setDetails(scoreDetails)
      setRecognized(scores.recognizedText ?? null)
      setAnalyzing(false)
      toast(`发音评分：${scores.overall} 分`, scores.overall >= 60 ? 'success' : 'warning')
    } catch (error) {
      setAnalyzing(false)
      console.error('Failed to analyze pronunciation:', error)
      toast(error instanceof Error ? error.message : '录音处理失败', 'error')
    }
  }

  const showZh = langMode === 'zh' || langMode === 'both'
  const heardWords = useMemo(
    () => (recognized ? alignHeardWords(sentence.en, recognized) : []),
    [recognized, sentence.en],
  )
  const t = langMode === 'en' ? labelsEn : labelsZh

  return (
    <div className={cn('rounded-xl border border-slate-200', open && 'ring-1 ring-primary-300')}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 p-4 text-left">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
          {index}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-base font-semibold text-slate-900">{sentence.en}</p>
          {showZh && <p className="text-sm text-slate-600">{sentence.zh}</p>}
          {sentence.hint && <p className="text-xs text-slate-400">{sentence.hint}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              playStandard()
            }}
            className="rounded p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-primary-600"
            title={t.play}
            aria-label={t.play}
          >
            <Volume2 className="h-4 w-4" />
          </button>
          <ChevronDown className={cn('h-5 w-5 text-slate-400 transition-transform', open && 'rotate-180')} />
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-slate-100"
          >
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={playStandard} className="gap-1.5">
                  <Volume2 className="h-4 w-4" />
                  {t.standard}
                </Button>
                {!recording ? (
                  <Button size="sm" onClick={start} className="gap-1.5">
                    <Mic className="h-4 w-4" />
                    {t.record}
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={stop} className="gap-1.5">
                    <MicOff className="h-4 w-4" />
                    {t.stop}
                  </Button>
                )}
                {userAudioUrl && !recording && !analyzing && (
                  <Button variant="outline" size="sm" onClick={playUserRecording} className="gap-1.5">
                    <Mic className="h-4 w-4" />
                    {t.mine}
                  </Button>
                )}
              </div>

              {analyzing && (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <LoadingSpinner size="sm" />
                  {t.analyzing}
                </div>
              )}

              {details && !analyzing && (
                <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-primary-600">{details.overall}</span>
                    <span className="text-xs text-slate-500">{t.overall}</span>
                    {details.accuracy !== null && (
                      <span className="text-xs text-emerald-600">
                        {t.accuracy} {details.accuracy}%
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <MiniScore label={t.fluency} value={details.fluency} />
                    <MiniScore label={t.stress} value={details.stress} />
                    <MiniScore label={t.linking} value={details.linking} />
                  </div>
                  {recognized && heardWords.length > 0 && (
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold text-slate-600">{t.heard}</span>
                      <span className="ml-1">
                        {heardWords.map((w, i) => (
                          <span
                            key={`${w.word}-${i}`}
                            className={w.status === 'correct' ? 'text-emerald-600' : 'text-red-500'}
                          >
                            {w.word}
                            {i < heardWords.length - 1 ? ' ' : ''}
                          </span>
                        ))}
                      </span>
                    </p>
                  )}
                  {details.feedback.length > 0 && (
                    <ul className="space-y-0.5 rounded bg-amber-50 p-2 text-xs text-amber-800">
                      {details.feedback.map((tip, i) => (
                        <li key={i}>· {tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <PronunciationGuideCard
                text={sentence.en}
                uiLanguage={langMode === 'en' ? 'en' : 'zh'}
                defaultOpen={false}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const labelsZh = {
  play: '播放发音',
  standard: '标准发音',
  record: '开始录音',
  stop: '结束录音',
  mine: '我的录音',
  analyzing: '正在分析发音……',
  overall: '综合评分',
  accuracy: '准确度',
  fluency: '流利度',
  stress: '重读',
  linking: '连读',
  heard: '识别到：',
}

const labelsEn = {
  play: 'Play',
  standard: 'Standard',
  record: 'Record',
  stop: 'Stop',
  mine: 'Mine',
  analyzing: 'Analyzing pronunciation...',
  overall: 'Overall',
  accuracy: 'Accuracy',
  fluency: 'Fluency',
  stress: 'Stress',
  linking: 'Linking',
  heard: 'Heard: ',
}

function MiniScore({ label, value }: { label: string; value: number | null }) {
  const color =
    value === null
      ? 'bg-slate-300'
      : value >= 80
        ? 'bg-emerald-500'
        : value >= 60
          ? 'bg-amber-500'
          : 'bg-rose-500'
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[11px] text-slate-500">{label}</span>
        <span className="text-xs font-semibold text-slate-700">{value === null ? '—' : value}</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={cn('h-full rounded-full', color)}
          style={{ width: `${value === null ? 0 : Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  )
}
