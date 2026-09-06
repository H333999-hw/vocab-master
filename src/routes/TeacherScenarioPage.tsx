import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { generateScenarioQuestions, type TeacherScenarioQuestion } from '@/lib/teacherPhrases'
import { cn } from '@/lib/utils'
import { useTeacherStore } from '@/store/teacherStore'
import type { TeacherPhrase } from '@/types'
import { ArrowLeft, CheckCircle2, MessageCircle, RotateCcw, Trophy, XCircle } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

const QUESTION_COUNT = 10

function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function checkInputAnswer(input: string, target: string): boolean {
  const a = normalizeForCompare(input)
  const b = normalizeForCompare(target)
  if (!a) return false
  if (a === b) return true
  if (a.includes(b) || b.includes(a)) return true
  const targetWords = b.split(' ').filter((w) => w.length > 2)
  if (targetWords.length === 0) return false
  const matched = targetWords.filter((w) => a.includes(w)).length
  return matched / targetWords.length >= 0.7
}

export default function TeacherScenarioPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { uiLanguage, addScenarioResult, recordStudyTime } = useTeacherStore()

  const [questions, setQuestions] = useState<TeacherScenarioQuestion[]>([])
  const [loading, setLoading] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedOption, setSelectedOption] = useState<string | null>(null)
  const [inputAnswer, setInputAnswer] = useState('')
  const [showResult, setShowResult] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [correctCount, setCorrectCount] = useState(0)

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

  async function startSession() {
    setLoading(true)
    try {
      const generated = await generateScenarioQuestions(QUESTION_COUNT)
      setQuestions(generated)
      setCurrentIndex(0)
      setCorrectCount(0)
      setCompleted(false)
      resetQuestionState()
    } catch (error) {
      console.error('Failed to generate scenario questions:', error)
      toast('生成题目失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  function resetQuestionState() {
    setSelectedOption(null)
    setInputAnswer('')
    setShowResult(false)
    setIsCorrect(false)
  }

  function submitAnswer() {
    const q = questions[currentIndex]
    if (!q) return

    let correct = false
    if (q.type === 'choice') {
      correct = selectedOption === q.correctPhrase.id
    } else {
      correct = checkInputAnswer(inputAnswer, q.correctPhrase.en)
    }

    setIsCorrect(correct)
    setShowResult(true)
    if (correct) {
      setCorrectCount((prev) => prev + 1)
    }
  }

  function nextQuestion() {
    if (currentIndex >= questions.length - 1) {
      const total = questions.length
      const score = Math.round((correctCount + (isCorrect ? 1 : 0)) / total * 100)
      addScenarioResult({
        correctCount: correctCount + (isCorrect ? 1 : 0),
        totalCount: total,
        score,
        createdAt: Date.now(),
      })
      setCompleted(true)
      toast(`训练完成，得分 ${score}`, score >= 60 ? 'success' : 'warning')
    } else {
      setCurrentIndex((prev) => prev + 1)
      resetQuestionState()
    }
  }

  const currentQuestion = questions[currentIndex]
  const progress = questions.length > 0 ? ((currentIndex + (showResult ? 1 : 0)) / questions.length) * 100 : 0

  if (loading) {
    return (
      <div className="py-12 text-center">
        <LoadingSpinner />
        <p className="mt-3 text-sm text-slate-500">
          {uiLanguage === 'zh' ? '正在生成情境题目……' : 'Generating scenario questions...'}
        </p>
      </div>
    )
  }

  if (!completed && questions.length === 0) {
    return (
      <StartScreen
        uiLanguage={uiLanguage}
        onStart={startSession}
        onBack={() => navigate('/teacher-phrases')}
      />
    )
  }

  if (completed) {
    return (
      <ResultScreen
        uiLanguage={uiLanguage}
        correctCount={correctCount + (isCorrect && !showResult ? 1 : 0)}
        totalCount={questions.length}
        questions={questions}
        onRestart={startSession}
        onBack={() => navigate('/teacher-phrases')}
      />
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/teacher-phrases')} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          {uiLanguage === 'zh' ? '返回' : 'Back'}
        </Button>
        <h1 className="text-xl font-bold text-slate-900">
          {uiLanguage === 'zh' ? '情境模拟' : 'Scenario Practice'}
        </h1>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between text-sm text-slate-600">
          <span>
            {uiLanguage === 'zh' ? '题目' : 'Question'} {currentIndex + 1} / {questions.length}
          </span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <motion.div
            className="h-full bg-primary-600"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        {currentQuestion && (
          <motion.div
            key={currentQuestion.id}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-lg leading-relaxed text-slate-900">
                  {currentQuestion.scenario}
                </CardTitle>
                <p className="text-sm text-slate-500">
                  {uiLanguage === 'zh'
                    ? '请选择或输入最合适的教师用语'
                    : 'Choose or enter the most appropriate teacher language'}
                </p>
              </CardHeader>
              <CardContent className="space-y-6">
                {currentQuestion.type === 'choice' && currentQuestion.options ? (
                  <div className="space-y-3">
                    {currentQuestion.options.map((option) => (
                      <OptionButton
                        key={option.id}
                        option={option}
                        selected={selectedOption === option.id}
                        disabled={showResult}
                        correct={showResult && option.id === currentQuestion.correctPhrase.id}
                        wrong={showResult && selectedOption === option.id && option.id !== currentQuestion.correctPhrase.id}
                        onClick={() => setSelectedOption(option.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <Input
                    value={inputAnswer}
                    onChange={(e) => setInputAnswer(e.target.value)}
                    disabled={showResult}
                    placeholder={uiLanguage === 'zh' ? '输入英文教师用语' : 'Enter English teacher language'}
                    className="text-lg"
                  />
                )}

                {showResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      'rounded-xl p-4',
                      isCorrect ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900',
                    )}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="h-5 w-5" />
                          {uiLanguage === 'zh' ? '回答正确' : 'Correct'}
                        </>
                      ) : (
                        <>
                          <XCircle className="h-5 w-5" />
                          {uiLanguage === 'zh' ? '回答错误' : 'Incorrect'}
                        </>
                      )}
                    </div>
                    <div className="mt-2">
                      <p className="font-medium">{currentQuestion.correctPhrase.en}</p>
                      <p className="text-sm opacity-90">{currentQuestion.correctPhrase.zh}</p>
                    </div>
                  </motion.div>
                )}

                <div className="flex justify-end">
                  {!showResult ? (
                    <Button
                      onClick={submitAnswer}
                      disabled={
                        currentQuestion.type === 'choice'
                          ? !selectedOption
                          : inputAnswer.trim().length === 0
                      }
                    >
                      {uiLanguage === 'zh' ? '提交答案' : 'Submit'}
                    </Button>
                  ) : (
                    <Button onClick={nextQuestion}>
                      {currentIndex >= questions.length - 1
                        ? uiLanguage === 'zh'
                          ? '查看结果'
                          : 'View Result'
                        : uiLanguage === 'zh'
                          ? '下一题'
                          : 'Next'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function StartScreen({
  uiLanguage,
  onStart,
  onBack,
}: {
  uiLanguage: 'zh' | 'en'
  onStart: () => void
  onBack: () => void
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 text-center">
      <Button variant="ghost" onClick={onBack} className="gap-1.5">
        <ArrowLeft className="h-4 w-4" />
        {uiLanguage === 'zh' ? '返回用语学习' : 'Back to Phrases'}
      </Button>

      <EmptyState
        icon={<MessageCircle className="h-12 w-12" />}
        title={uiLanguage === 'zh' ? '情境模拟训练' : 'Scenario Practice'}
        description={
          uiLanguage === 'zh'
            ? '根据真实课堂教学情境，选择或输入最合适的教师用语。每轮 10 题，混合选择题与输入题。'
            : 'Choose or enter the most appropriate teacher language based on real classroom scenarios. 10 questions per round.'
        }
      />

      <Button onClick={onStart} size="lg" className="gap-2">
        {uiLanguage === 'zh' ? '开始训练' : 'Start Practice'}
      </Button>
    </div>
  )
}

function ResultScreen({
  uiLanguage,
  correctCount,
  totalCount,
  questions,
  onRestart,
  onBack,
}: {
  uiLanguage: 'zh' | 'en'
  correctCount: number
  totalCount: number
  questions: TeacherScenarioQuestion[]
  onRestart: () => void
  onBack: () => void
}) {
  const score = useMemo(() => Math.round((correctCount / totalCount) * 100), [correctCount, totalCount])

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardContent className="py-12 text-center">
          <Trophy className="mx-auto h-12 w-12 text-primary-600" />
          <h2 className="mt-4 text-2xl font-bold text-slate-900">
            {uiLanguage === 'zh' ? '训练完成' : 'Practice Completed'}
          </h2>
          <p className="mt-2 text-5xl font-bold text-primary-600">{score}</p>
          <p className="text-sm text-slate-500">
            {correctCount} / {totalCount}{' '}
            {uiLanguage === 'zh' ? '答对' : 'correct'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={onRestart} className="gap-1.5">
              <RotateCcw className="h-4 w-4" />
              {uiLanguage === 'zh' ? '再来一次' : 'Try Again'}
            </Button>
            <Button variant="outline" onClick={onBack}>
              {uiLanguage === 'zh' ? '返回用语学习' : 'Back to Phrases'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h3 className="font-semibold text-slate-900">
          {uiLanguage === 'zh' ? '本题回顾' : 'Question Review'}
        </h3>
        {questions.map((q, idx) => (
          <Card key={q.id}>
            <CardContent className="py-4">
              <p className="text-sm text-slate-500">
                {uiLanguage === 'zh' ? '题目' : 'Question'} {idx + 1}
              </p>
              <p className="mt-1 text-slate-900">{q.scenario}</p>
              <p className="mt-2 font-medium text-primary-700">{q.correctPhrase.en}</p>
              <p className="text-sm text-slate-600">{q.correctPhrase.zh}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

function OptionButton({
  option,
  selected,
  disabled,
  correct,
  wrong,
  onClick,
}: {
  option: TeacherPhrase
  selected: boolean
  disabled: boolean
  correct: boolean
  wrong: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'w-full rounded-xl border p-4 text-left transition-all',
        correct
          ? 'border-green-500 bg-green-50 text-green-900'
          : wrong
            ? 'border-red-500 bg-red-50 text-red-900'
            : selected
              ? 'border-primary-500 bg-primary-50 text-primary-900'
              : 'border-slate-200 bg-white hover:border-primary-300 hover:bg-primary-50',
        disabled && !correct && !wrong && 'opacity-60',
      )}
    >
      <p className="font-medium">{option.en}</p>
      <p className="mt-1 text-sm opacity-80">{option.zh}</p>
    </button>
  )
}
