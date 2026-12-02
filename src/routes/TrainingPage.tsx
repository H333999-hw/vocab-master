import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { addWrongAnswer } from '@/lib/db'
import { loadStarterData } from '@/lib/dictionary'
import { cn, generateId, normalizeWord, shuffle } from '@/lib/utils'
import type { TrainingConfig, TrainingMode, TrainingQuestion, TrainingSession, VocabStatus, WordEntry } from '@/types'
import { BookOpen, CheckCircle2, Clock, GraduationCap, RotateCcw, Trophy, XCircle } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useVocab } from '@/hooks/useVocab'

const modeLabels: Record<TrainingMode, string> = {
  spelling: '拼写练习',
  meaningMatch: '词义匹配',
  listening: '听力辨析',
  fillBlank: '例句填空',
}

const difficultyOptions = [
  { value: 'all', label: '全部难度' },
  { value: 'easy', label: '简单' },
  { value: 'medium', label: '中等' },
  { value: 'hard', label: '困难' },
]

export default function TrainingPage() {
  const navigate = useNavigate()
  const { vocabItems } = useVocab()
  const [allWords, setAllWords] = useState<WordEntry[]>([])
  const [session, setSession] = useState<TrainingSession | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [selectedOption, setSelectedOption] = useState<string | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [startTime, setStartTime] = useState(0)
  const [wrongAnswers, setWrongAnswers] = useState<TrainingQuestion[]>([])

  const [config, setConfig] = useState<TrainingConfig>({
    mode: 'meaningMatch',
    questionCount: 10,
    filters: { source: 'vocab', difficulty: 'all', statuses: [] },
  })

  useEffect(() => {
    loadStarterData().then(setAllWords)
  }, [])

  const eligibleWords = useMemo(() => {
    let source = config.filters.source === 'vocab' ? allWords.filter((w) => vocabItems.some((i) => i.wordId === w.id)) : allWords
    if (config.filters.difficulty && config.filters.difficulty !== 'all') {
      source = source.filter((w) => w.difficulty === config.filters.difficulty)
    }
    if (config.filters.statuses && config.filters.statuses.length > 0) {
      const ids = new Set(vocabItems.filter((i) => config.filters.statuses?.includes(i.status)).map((i) => i.wordId))
      source = source.filter((w) => ids.has(w.id))
    }
    return source
  }, [allWords, vocabItems, config.filters])

  async function startTraining() {
    const words = shuffle(eligibleWords).slice(0, config.questionCount)
    if (words.length === 0) {
      return
    }
    const questions = generateQuestions(words, allWords, config.mode)
    if (questions.length === 0) return

    setSession({
      id: generateId(),
      config,
      questions,
      createdAt: Date.now(),
    })
    setCurrentIndex(0)
    setCompleted(false)
    setWrongAnswers([])
    setStartTime(Date.now())
    resetQuestionState()
  }

  function resetQuestionState() {
    setAnswer('')
    setSelectedOption(null)
    setShowResult(false)
    setIsCorrect(false)
  }

  async function submitAnswer() {
    if (!session) return
    const q = session.questions[currentIndex]
    let userAns = ''
    if (q.type === 'spelling' || q.type === 'fillBlank') userAns = answer.trim()
    else userAns = selectedOption ?? ''

    const correct = normalizeWord(userAns) === normalizeWord(q.correctAnswer)
    setIsCorrect(correct)
    setShowResult(true)

    const duration = Date.now() - startTime
    const updatedQuestions = [...session.questions]
    updatedQuestions[currentIndex] = {
      ...q,
      userAnswer: userAns,
      isCorrect: correct,
      durationMs: duration,
    }
    setSession((prev) => (prev ? { ...prev, questions: updatedQuestions } : prev))

    if (!correct) {
      setWrongAnswers((prev) => [...prev, updatedQuestions[currentIndex]])
      await addWrongAnswer({
        id: generateId(),
        wordId: q.wordId,
        questionType: q.type,
        sessionId: session.id,
        createdAt: Date.now(),
        userAnswer: userAns,
        correctAnswer: q.correctAnswer,
      })
    }
  }

  function nextQuestion() {
    if (!session) return
    if (currentIndex >= session.questions.length - 1) {
      const correctCount = session.questions.filter((q) => q.isCorrect).length
      const accuracy = Math.round((correctCount / session.questions.length) * 100)
      setSession((prev) =>
        prev
          ? {
              ...prev,
              completedAt: Date.now(),
              accuracy,
              errorRate: 100 - accuracy,
            }
          : prev,
      )
      setCompleted(true)
      return
    }
    setCurrentIndex((i) => i + 1)
    resetQuestionState()
    setStartTime(Date.now())
  }

  const currentQuestion = session?.questions[currentIndex]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">单词训练</h1>
        <p className="mt-1 text-sm text-slate-500">选择训练模式，检验学习成果</p>
      </div>

      {!session && (
        <TrainingConfigPanel
          config={config}
          onChange={setConfig}
          eligibleCount={eligibleWords.length}
          onStart={startTraining}
          vocabCount={vocabItems.length}
        />
      )}

      {session && !completed && currentQuestion && (
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="text-sm text-slate-500">
                题目 {currentIndex + 1} / {session.questions.length}
              </div>
              <div className="flex items-center gap-1 text-sm text-slate-500">
                <Clock className="h-4 w-4" />
                {modeLabels[session.config.mode]}
              </div>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full bg-primary-600 transition-all"
                style={{ width: `${((currentIndex + 1) / session.questions.length) * 100}%` }}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <QuestionContent
              question={currentQuestion}
              allWords={allWords}
              answer={answer}
              setAnswer={setAnswer}
              selectedOption={selectedOption}
              setSelectedOption={setSelectedOption}
              disabled={showResult}
            />

            <AnimatePresence>
              {showResult && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className={cn(
                    'rounded-lg p-4',
                    isCorrect ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800',
                  )}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                    {isCorrect ? '回答正确' : '回答错误'}
                  </div>
                  {!isCorrect && (
                    <p className="mt-1">
                      正确答案：<span className="font-semibold">{currentQuestion.correctAnswer}</span>
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex justify-end">
              {!showResult ? (
                <Button onClick={submitAnswer} disabled={!canSubmit(currentQuestion, answer, selectedOption)}>
                  提交答案
                </Button>
              ) : (
                <Button onClick={nextQuestion}>下一题</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {session && completed && (
        <TrainingResult
          session={session}
          wrongAnswers={wrongAnswers}
          onRestart={() => setSession(null)}
          onGoVocab={() => navigate('/vocab')}
        />
      )}
    </div>
  )
}

function canSubmit(q: TrainingQuestion, answer: string, selected: string | null): boolean {
  if (q.type === 'spelling' || q.type === 'fillBlank') return answer.trim().length > 0
  return selected !== null
}

/** 手机端兼容：选择正确的英文 voice 后朗读 */
function speakWithEnglishVoice(text: string) {
  if (!text || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.85
  const voices = window.speechSynthesis.getVoices()
  const voice = voices.find((v) => v.lang === 'en-US') || voices.find((v) => v.lang.startsWith('en'))
  if (voice) u.voice = voice
  window.speechSynthesis.speak(u)
}

function TrainingConfigPanel({
  config,
  onChange,
  eligibleCount,
  onStart,
  vocabCount,
}: {
  config: TrainingConfig
  onChange: (c: TrainingConfig) => void
  eligibleCount: number
  onStart: () => void
  vocabCount: number
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>训练设置</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">训练模式</label>
            <Select
              value={config.mode}
              onChange={(e) => onChange({ ...config, mode: e.target.value as TrainingMode })}
            >
              {Object.entries(modeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">题目数量</label>
            <Input
              type="number"
              min={3}
              max={50}
              value={config.questionCount}
              onChange={(e) => onChange({ ...config, questionCount: Math.min(50, Math.max(3, Number(e.target.value))) })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">单词来源</label>
            <Select
              value={config.filters.source}
              onChange={(e) => onChange({ ...config, filters: { ...config.filters, source: e.target.value as 'vocab' | 'all' } })}
            >
              <option value="vocab">我的单词表</option>
              <option value="all">全部词库</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">难度筛选</label>
            <Select
              value={config.filters.difficulty}
              onChange={(e) => onChange({ ...config, filters: { ...config.filters, difficulty: e.target.value as TrainingConfig['filters']['difficulty'] } })}
            >
              {difficultyOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700">状态筛选（可多选）</label>
          <div className="flex flex-wrap gap-2">
            {(['new', 'learning', 'needsReview', 'mastered'] as VocabStatus[]).map((status) => {
              const selected = config.filters.statuses?.includes(status) ?? false
              const labels: Record<VocabStatus, string> = {
                new: '新词',
                learning: '学习中',
                needsReview: '需复习',
                mastered: '已掌握',
              }
              return (
                <button
                  key={status}
                  onClick={() => {
                    const current = config.filters.statuses ?? []
                    const next = selected ? current.filter((s) => s !== status) : [...current, status]
                    onChange({ ...config, filters: { ...config.filters, statuses: next } })
                  }}
                  className={cn(
                    'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                    selected ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                >
                  {labels[status]}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-slate-50 p-4">
          <div className="text-sm text-slate-600">
            符合条件的单词：<span className="font-semibold text-slate-900">{eligibleCount}</span>
          </div>
          <Button onClick={onStart} disabled={eligibleCount === 0}>
            开始训练
          </Button>
        </div>

        {vocabCount === 0 && (
          <EmptyState
            icon={<BookOpen className="h-10 w-10" />}
            title="单词表为空"
            description="请先添加一些单词到单词表，或选择“全部词库”作为来源。"
          />
        )}
      </CardContent>
    </Card>
  )
}

function QuestionContent({
  question,
  allWords,
  answer,
  setAnswer,
  selectedOption,
  setSelectedOption,
  disabled,
}: {
  question: TrainingQuestion
  allWords: WordEntry[]
  answer: string
  setAnswer: (v: string) => void
  selectedOption: string | null
  setSelectedOption: (v: string) => void
  disabled: boolean
}) {
  const word = allWords.find((w) => w.id === question.wordId)

  if (question.type === 'spelling') {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-sm text-slate-500">请根据释义拼写单词</p>
          <p className="mt-2 text-lg font-medium text-slate-900">{question.prompt}</p>
        </div>
        <Input
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="输入单词"
          disabled={disabled}
          autoFocus
        />
      </div>
    )
  }

  if (question.type === 'meaningMatch') {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-2xl font-bold text-slate-900">{word?.word}</p>
          <p className="mt-2 text-sm text-slate-500">请选择正确释义</p>
        </div>
        <div className="grid gap-2">
          {question.options?.map((opt) => (
            <button
              key={opt}
              onClick={() => !disabled && setSelectedOption(opt)}
              disabled={disabled}
              className={cn(
                'rounded-lg border px-4 py-3 text-left text-sm transition-colors',
                selectedOption === opt
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-slate-200 bg-white hover:bg-slate-50',
              )}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (question.type === 'listening') {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-sm text-slate-500">听发音，选择正确的单词</p>
          <Button
            variant="outline"
            onClick={() => {
              const audioUrl = word?.audioUsUrl
              if (audioUrl) {
                new Audio(audioUrl).play().catch(() => {
                  speakWithEnglishVoice(word?.word ?? '')
                })
              } else {
                speakWithEnglishVoice(word?.word ?? '')
              }
            }}
            className="mt-3 gap-2"
          >
            <GraduationCap className="h-4 w-4" />
            播放发音
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {question.options?.map((opt) => (
            <button
              key={opt}
              onClick={() => !disabled && setSelectedOption(opt)}
              disabled={disabled}
              className={cn(
                'rounded-lg border px-4 py-3 text-center text-sm font-medium transition-colors',
                selectedOption === opt
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-slate-200 bg-white hover:bg-slate-50',
              )}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (question.type === 'fillBlank') {
    const parts = question.prompt.split('_____')
    return (
      <div className="space-y-4">
        <p className="text-center text-sm text-slate-500">请根据句意填入正确单词</p>
        <p className="text-lg leading-relaxed text-slate-900">
          {parts[0]}
          <span className="mx-1 inline-block min-w-[4rem] border-b-2 border-primary-500 text-center font-semibold text-primary-700">
            {answer || ' '}
          </span>
          {parts[1]}
        </p>
        <p className="text-sm text-slate-600">{question.hint}</p>
        <Input
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="输入缺失的单词"
          disabled={disabled}
          autoFocus
        />
      </div>
    )
  }

  return null
}

function TrainingResult({
  session,
  wrongAnswers,
  onRestart,
  onGoVocab,
}: {
  session: TrainingSession
  wrongAnswers: TrainingQuestion[]
  onRestart: () => void
  onGoVocab: () => void
}) {
  const accuracy = session.accuracy ?? 0
  return (
    <Card>
      <CardContent className="space-y-6 py-8 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary-100 text-primary-600">
          <Trophy className="h-10 w-10" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-slate-900">训练完成</h2>
          <p className="mt-1 text-slate-500">
            正确率 <span className="text-2xl font-bold text-primary-600">{accuracy}%</span>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg bg-slate-50 p-4">
            <div className="text-2xl font-bold text-slate-900">
              {session.questions.filter((q) => q.isCorrect).length}
            </div>
            <div className="text-sm text-slate-500">答对</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <div className="text-2xl font-bold text-slate-900">
              {session.questions.filter((q) => !q.isCorrect).length}
            </div>
            <div className="text-sm text-slate-500">答错</div>
          </div>
        </div>

        {wrongAnswers.length > 0 && (
          <div className="text-left">
            <h3 className="mb-3 font-semibold text-slate-900">错题回顾</h3>
            <div className="space-y-2">
              {wrongAnswers.map((q) => (
                <div key={q.id} className="rounded-lg border border-red-100 bg-red-50 p-3 text-sm">
                  <p className="text-slate-900">{q.prompt}</p>
                  <p className="mt-1 text-red-700">
                    你的答案：{q.userAnswer ?? '-'} · 正确答案：{q.correctAnswer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-center gap-3">
          <Button variant="outline" onClick={onRestart} className="gap-1.5">
            <RotateCcw className="h-4 w-4" />
            再来一次
          </Button>
          <Button onClick={onGoVocab} className="gap-1.5">
            <BookOpen className="h-4 w-4" />
            查看单词表
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function generateQuestions(words: WordEntry[], allWords: WordEntry[], mode: TrainingMode): TrainingQuestion[] {
  const distractorPool = allWords.length >= 4 ? allWords : words

  if (mode === 'spelling') {
    return shuffle(words).map((w) => ({
      id: generateId(),
      wordId: w.id,
      type: 'spelling' as const,
      prompt: w.definitions[0]?.translation ?? w.definitions[0]?.meaning ?? '',
      correctAnswer: w.word,
    }))
  }

  if (mode === 'meaningMatch') {
    return shuffle(words).map((w) => {
      const other = shuffle(distractorPool.filter((x) => x.id !== w.id)).slice(0, 3)
      const options = shuffle([
        ...other.map((x) => x.definitions[0]?.translation ?? x.definitions[0]?.meaning ?? ''),
        w.definitions[0]?.translation ?? w.definitions[0]?.meaning ?? '',
      ])
      return {
        id: generateId(),
        wordId: w.id,
        type: 'meaningMatch' as const,
        prompt: w.word,
        options,
        correctAnswer: w.definitions[0]?.translation ?? w.definitions[0]?.meaning ?? '',
      }
    })
  }

  if (mode === 'listening') {
    return shuffle(words).map((w) => {
      const other = shuffle(distractorPool.filter((x) => x.id !== w.id)).slice(0, 3)
      const options = shuffle([...other.map((x) => x.word), w.word])
      return {
        id: generateId(),
        wordId: w.id,
        type: 'listening' as const,
        prompt: '',
        options,
        correctAnswer: w.word,
      }
    })
  }

  if (mode === 'fillBlank') {
    return shuffle(words)
      .filter((w) => w.examples.length > 0)
      .map((w) => {
        const ex = w.examples[0]
        const prompt = ex.en.replace(new RegExp(`\\b${w.word}\\b`, 'gi'), '_____')
        return {
          id: generateId(),
          wordId: w.id,
          type: 'fillBlank' as const,
          prompt,
          hint: ex.zh,
          correctAnswer: w.word,
        }
      })
  }

  return []
}

