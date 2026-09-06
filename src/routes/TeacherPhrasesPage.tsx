import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import {
  createRecorderState,
  startRecording,
  stopRecording,
} from '@/lib/audio'
import { scorePronunciation } from '@/lib/scorer'
import {
  filterTeacherPhrases,
  getTeacherCategories,
  type TeacherPhraseFilters,
} from '@/lib/teacherPhrases'
import { cn } from '@/lib/utils'
import { useTeacherStore } from '@/store/teacherStore'
import type { TeacherGrade, TeacherPhrase, TeacherPhraseCategory, TeacherPhraseDifficulty } from '@/types'
import {
  ArrowRight,
  BookOpen,
  Clock,
  Heart,
  Languages,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  Star,
  Trophy,
  Volume2,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

const difficultyOptions = [
  { value: 'all', label: '全部难度' },
  { value: 'beginner', label: '初级' },
  { value: 'intermediate', label: '中级' },
  { value: 'advanced', label: '高级' },
]

const difficultyLabels: Record<TeacherPhraseDifficulty, string> = {
  beginner: '初级',
  intermediate: '中级',
  advanced: '高级',
}

const gradeOptions = [
  { value: 'all', label: '全部学段' },
  { value: 'grade7', label: '初一' },
  { value: 'grade8', label: '初二' },
  { value: 'grade9', label: '初三' },
  { value: 'grade10', label: '高一' },
  { value: 'grade11', label: '高二' },
  { value: 'grade12', label: '高三' },
  { value: 'college', label: '大学' },
]

const gradeLabels: Record<TeacherGrade, string> = {
  grade7: '初一',
  grade8: '初二',
  grade9: '初三',
  grade10: '高一',
  grade11: '高二',
  grade12: '高三',
  college: '大学',
}

export default function TeacherPhrasesPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const {
    currentCategory,
    difficultyFilter,
    gradeFilter,
    searchQuery,
    uiLanguage,
    favorites,
    mastered,
    studyTimeMinutes,
    pronunciationScores,
    scenarioResults,
    setCategory,
    setDifficultyFilter,
    setGradeFilter,
    setSearchQuery,
    setUiLanguage,
    toggleFavorite,
    markMastered,
    unmarkMastered,
    recordStudyTime,
    addPronunciationScore,
    isFavorite,
    isMastered,
    resetFilters,
  } = useTeacherStore()

  const [categories, setCategories] = useState<TeacherPhraseCategory[]>([])
  const [phrases, setPhrases] = useState<TeacherPhrase[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPhrase, setSelectedPhrase] = useState<TeacherPhrase | null>(null)

  useEffect(() => {
    async function init() {
      try {
        const cats = await getTeacherCategories()
        setCategories(cats)
        const filtered = await filterTeacherPhrases(buildFilters())
        setPhrases(filtered)
      } catch (error) {
        console.error('Failed to load teacher phrases:', error)
        toast('加载教师用语失败', 'error')
      } finally {
        setLoading(false)
      }
    }
    void init()
  }, [currentCategory, difficultyFilter, gradeFilter, searchQuery])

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

  function buildFilters(): TeacherPhraseFilters {
    return {
      categoryId: currentCategory,
      difficulty: difficultyFilter,
      grade: gradeFilter,
      query: searchQuery,
    }
  }

  const averageScenarioScore = useMemo(() => {
    if (scenarioResults.length === 0) return 0
    const total = scenarioResults.reduce((sum, r) => sum + r.score, 0)
    return Math.round(total / scenarioResults.length)
  }, [scenarioResults])

  const averagePronunciationScore = useMemo(() => {
    if (pronunciationScores.length === 0) return 0
    const total = pronunciationScores.reduce((sum, s) => sum + s.score, 0)
    return Math.round(total / pronunciationScores.length)
  }, [pronunciationScores])

  function handleToggleFavorite(phrase: TeacherPhrase) {
    toggleFavorite(phrase.id)
    toast(isFavorite(phrase.id) ? '已取消收藏' : '已收藏', 'info')
  }

  function handleToggleMastered(phrase: TeacherPhrase) {
    if (isMastered(phrase.id)) {
      unmarkMastered(phrase.id)
      toast('已标记为未掌握', 'info')
    } else {
      markMastered(phrase.id)
      toast('已标记为掌握', 'success')
    }
  }

  return (
    <div className="space-y-6">
      <HeaderSection
        uiLanguage={uiLanguage}
        onToggleLanguage={() => setUiLanguage(uiLanguage === 'zh' ? 'en' : 'zh')}
        onStartScenario={() => navigate('/teacher-scenario')}
      />

      <StatsSection
        uiLanguage={uiLanguage}
        studyTimeMinutes={studyTimeMinutes}
        masteredCount={mastered.length}
        favoriteCount={favorites.length}
        averageScenarioScore={averageScenarioScore}
        averagePronunciationScore={averagePronunciationScore}
      />

      <FilterBar
        categories={categories}
        currentCategory={currentCategory}
        difficultyFilter={difficultyFilter}
        gradeFilter={gradeFilter}
        searchQuery={searchQuery}
        uiLanguage={uiLanguage}
        onCategoryChange={setCategory}
        onDifficultyChange={setDifficultyFilter}
        onGradeChange={setGradeFilter}
        onSearchChange={setSearchQuery}
        onReset={resetFilters}
      />

      {loading ? (
        <div className="py-12">
          <LoadingSpinner />
        </div>
      ) : phrases.length === 0 ? (
        <EmptyState
          icon={<Search className="h-10 w-10" />}
          title={uiLanguage === 'zh' ? '未找到匹配用语' : 'No matching phrases'}
          description={
            uiLanguage === 'zh'
              ? '请尝试调整筛选条件或搜索关键词。'
              : 'Try adjusting filters or search keywords.'
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            {phrases.map((phrase) => (
              <PhraseCard
                key={phrase.id}
                phrase={phrase}
                uiLanguage={uiLanguage}
                isSelected={selectedPhrase?.id === phrase.id}
                isFavorite={isFavorite(phrase.id)}
                isMastered={isMastered(phrase.id)}
                onSelect={() => setSelectedPhrase(phrase)}
                onToggleFavorite={() => handleToggleFavorite(phrase)}
                onToggleMastered={() => handleToggleMastered(phrase)}
              />
            ))}
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-24">
              {selectedPhrase ? (
                <PronunciationPanel
                  phrase={selectedPhrase}
                  uiLanguage={uiLanguage}
                  onScore={(score) =>
                    addPronunciationScore({ phraseId: selectedPhrase.id, score, createdAt: Date.now() })
                  }
                />
              ) : (
                <Card>
                  <CardContent className="py-12 text-center">
                    <MessageCircle className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-slate-500">选择一条用语开始发音训练</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {selectedPhrase && (
          <MobilePracticeModal
            phrase={selectedPhrase}
            uiLanguage={uiLanguage}
            onClose={() => setSelectedPhrase(null)}
            onScore={(score) =>
              addPronunciationScore({ phraseId: selectedPhrase.id, score, createdAt: Date.now() })
            }
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function HeaderSection({
  uiLanguage,
  onToggleLanguage,
  onStartScenario,
}: {
  uiLanguage: 'zh' | 'en'
  onToggleLanguage: () => void
  onStartScenario: () => void
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {uiLanguage === 'zh' ? '教师用语训练' : 'Teacher Language Training'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {uiLanguage === 'zh'
            ? '系统学习初中英语课堂必备教学用语'
            : 'Essential classroom language for junior high English teachers'}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onToggleLanguage} className="gap-1.5">
          <Languages className="h-4 w-4" />
          {uiLanguage === 'zh' ? 'English' : '中文'}
        </Button>
        <Button onClick={onStartScenario} className="gap-1.5">
          <MessageCircle className="h-4 w-4" />
          {uiLanguage === 'zh' ? '情境模拟' : 'Scenario Practice'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function StatsSection({
  uiLanguage,
  studyTimeMinutes,
  masteredCount,
  favoriteCount,
  averageScenarioScore,
  averagePronunciationScore,
}: {
  uiLanguage: 'zh' | 'en'
  studyTimeMinutes: number
  masteredCount: number
  favoriteCount: number
  averageScenarioScore: number
  averagePronunciationScore: number
}) {
  const t = uiLanguage === 'zh' ? zhLabels : enLabels
  const items = [
    { icon: Clock, label: t.studyTime, value: `${studyTimeMinutes} min` },
    { icon: BookOpen, label: t.mastered, value: String(masteredCount) },
    { icon: Heart, label: t.favorites, value: String(favoriteCount) },
    { icon: Trophy, label: t.scenarioScore, value: `${averageScenarioScore}` },
    { icon: Star, label: t.pronunciationScore, value: `${averagePronunciationScore}` },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="flex items-center gap-3 py-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
              <item.icon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900">{item.value}</div>
              <div className="text-xs text-slate-500">{item.label}</div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

const zhLabels = {
  studyTime: '学习时长',
  mastered: '已掌握',
  favorites: '收藏',
  scenarioScore: '情境均分',
  pronunciationScore: '发音均分',
}

const enLabels = {
  studyTime: 'Study Time',
  mastered: 'Mastered',
  favorites: 'Favorites',
  scenarioScore: 'Scenario Avg',
  pronunciationScore: 'Pronunciation Avg',
}

function FilterBar({
  categories,
  currentCategory,
  difficultyFilter,
  gradeFilter,
  searchQuery,
  uiLanguage,
  onCategoryChange,
  onDifficultyChange,
  onGradeChange,
  onSearchChange,
  onReset,
}: {
  categories: TeacherPhraseCategory[]
  currentCategory: string
  difficultyFilter: TeacherPhraseDifficulty | 'all'
  gradeFilter: TeacherGrade | 'all'
  searchQuery: string
  uiLanguage: 'zh' | 'en'
  onCategoryChange: (category: string) => void
  onDifficultyChange: (difficulty: TeacherPhraseDifficulty | 'all') => void
  onGradeChange: (grade: TeacherGrade | 'all') => void
  onSearchChange: (query: string) => void
  onReset: () => void
}) {
  return (
    <Card>
      <CardContent className="space-y-4 py-4">
        <div className="flex flex-wrap gap-2">
          <CategoryButton
            active={currentCategory === 'all'}
            onClick={() => onCategoryChange('all')}
            label={uiLanguage === 'zh' ? '全部' : 'All'}
          />
          {categories.map((c) => (
            <CategoryButton
              key={c.id}
              active={currentCategory === c.id}
              onClick={() => onCategoryChange(c.id)}
              label={uiLanguage === 'zh' ? c.title : c.titleEn}
            />
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={uiLanguage === 'zh' ? '搜索英文、中文或情境' : 'Search English, Chinese or context'}
              className="pl-10"
            />
          </div>
          <Select
            value={difficultyFilter}
            onChange={(e) => onDifficultyChange(e.target.value as TeacherPhraseDifficulty | 'all')}
            className="sm:w-36"
          >
            {difficultyOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
          <Select
            value={gradeFilter}
            onChange={(e) => onGradeChange(e.target.value as TeacherGrade | 'all')}
            className="sm:w-36"
          >
            {gradeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
          <Button variant="ghost" onClick={onReset} className="gap-1.5">
            <RotateCcw className="h-4 w-4" />
            {uiLanguage === 'zh' ? '重置' : 'Reset'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function CategoryButton({
  active,
  onClick,
  label,
}: {
  active: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'bg-primary-600 text-white'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
      )}
    >
      {label}
    </button>
  )
}

function PhraseCard({
  phrase,
  uiLanguage,
  isSelected,
  isFavorite,
  isMastered,
  onSelect,
  onToggleFavorite,
  onToggleMastered,
}: {
  phrase: TeacherPhrase
  uiLanguage: 'zh' | 'en'
  isSelected: boolean
  isFavorite: boolean
  isMastered: boolean
  onSelect: () => void
  onToggleFavorite: () => void
  onToggleMastered: () => void
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={onSelect}
      className={cn(
        'cursor-pointer rounded-xl border bg-white p-4 shadow-sm transition-all hover:shadow-md',
        isSelected ? 'border-primary-500 ring-1 ring-primary-500' : 'border-slate-200',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <p className="text-lg font-semibold text-slate-900">{phrase.en}</p>
          <p className="mt-1 text-slate-600">{phrase.zh}</p>
          <p className="mt-2 text-sm text-slate-500">{phrase.scenario}</p>
        </div>
        <div className="flex flex-col gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onToggleFavorite()
            }}
            className={cn(
              'rounded-full p-1.5 transition-colors',
              isFavorite ? 'text-red-500 hover:bg-red-50' : 'text-slate-400 hover:bg-slate-100',
            )}
            aria-label="收藏"
          >
            <Heart className={cn('h-5 w-5', isFavorite && 'fill-current')} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onToggleMastered()
            }}
            className={cn(
              'rounded-full p-1.5 transition-colors',
              isMastered ? 'text-yellow-500 hover:bg-yellow-50' : 'text-slate-400 hover:bg-slate-100',
            )}
            aria-label="掌握"
          >
            <Star className={cn('h-5 w-5', isMastered && 'fill-current')} />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge variant="default">{difficultyLabels[phrase.difficulty]}</Badge>
        {phrase.grades.map((g) => (
          <Badge variant="info">
            {gradeLabels[g]}
          </Badge>
        ))}
      </div>

      {isSelected && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-4 border-t border-slate-100 pt-4"
        >
          {phrase.tips.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-semibold text-slate-700">
                {uiLanguage === 'zh' ? '使用技巧' : 'Tips'}
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-slate-600">
                {phrase.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
          {phrase.cautions.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700">
                {uiLanguage === 'zh' ? '注意事项' : 'Cautions'}
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-slate-600">
                {phrase.cautions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </motion.div>
  )
}

function PronunciationPanel({
  phrase,
  uiLanguage,
  onScore,
}: {
  phrase: TeacherPhrase
  uiLanguage: 'zh' | 'en'
  onScore: (score: number) => void
}) {
  const { toast } = useToast()
  const accent = 'us'
  const [recording, setRecording] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [latestScore, setLatestScore] = useState<number | null>(null)
  const [userAudioUrl, setUserAudioUrl] = useState<string | null>(null)
  const recorderRef = useRef(createRecorderState())
  const userAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    return () => {
      if (userAudioUrl) URL.revokeObjectURL(userAudioUrl)
    }
  }, [userAudioUrl])

  function playStandard() {
    const u = new SpeechSynthesisUtterance(phrase.en)
    u.lang = accent === 'us' ? 'en-US' : 'en-GB'
    u.rate = 0.9
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  }

  function playUserRecording() {
    if (userAudioRef.current && userAudioUrl) {
      userAudioRef.current.currentTime = 0
      void userAudioRef.current.play()
    }
  }

  async function start() {
    try {
      if (userAudioUrl) {
        URL.revokeObjectURL(userAudioUrl)
        setUserAudioUrl(null)
      }
      recorderRef.current = createRecorderState()
      await startRecording(recorderRef.current)
      setRecording(true)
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
      const { scores } = await scorePronunciation(blob, undefined)
      setLatestScore(scores.overall)
      onScore(scores.overall)
      setAnalyzing(false)
      toast(
        uiLanguage === 'zh' ? `发音评分：${scores.overall} 分` : `Score: ${scores.overall}`,
        scores.overall >= 60 ? 'success' : 'warning',
      )
    } catch (error) {
      setAnalyzing(false)
      console.error('Failed to analyze pronunciation:', error)
      toast(error instanceof Error ? error.message : '录音处理失败', 'error')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {uiLanguage === 'zh' ? '发音训练' : 'Pronunciation Practice'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-lg font-semibold text-slate-900">{phrase.en}</p>
          <p className="mt-1 text-slate-600">{phrase.zh}</p>
        </div>

        <Button variant="outline" onClick={playStandard} className="w-full gap-1.5">
          <Volume2 className="h-4 w-4" />
          {uiLanguage === 'zh' ? '播放标准发音' : 'Play Standard'}
        </Button>

        <div className="flex flex-col items-center gap-3 rounded-xl bg-slate-50 p-6">
          {!recording ? (
            <Button onClick={start} className="gap-2" size="lg">
              <Mic className="h-5 w-5" />
              {uiLanguage === 'zh' ? '开始录音' : 'Start Recording'}
            </Button>
          ) : (
            <Button onClick={stop} variant="danger" className="gap-2" size="lg">
              <MicOff className="h-5 w-5" />
              {uiLanguage === 'zh' ? '结束录音' : 'Stop Recording'}
            </Button>
          )}
          {analyzing && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <LoadingSpinner size="sm" />
              {uiLanguage === 'zh' ? '正在分析发音……' : 'Analyzing pronunciation...'}
            </div>
          )}
          {latestScore !== null && !analyzing && (
            <div className="text-center">
              <p className="text-3xl font-bold text-primary-600">{latestScore}</p>
              <p className="text-xs text-slate-500">
                {uiLanguage === 'zh' ? '本次评分' : 'Latest Score'}
              </p>
            </div>
          )}
          {userAudioUrl && !analyzing && (
            <div className="w-full space-y-2 border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-slate-700">
                {uiLanguage === 'zh' ? '录音对比' : 'Recording Comparison'}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={playStandard} className="flex-1 gap-1.5">
                  <Volume2 className="h-4 w-4" />
                  {uiLanguage === 'zh' ? '标准' : 'Standard'}
                </Button>
                <Button variant="outline" size="sm" onClick={playUserRecording} className="flex-1 gap-1.5">
                  <Mic className="h-4 w-4" />
                  {uiLanguage === 'zh' ? '我的录音' : 'Mine'}
                </Button>
              </div>
              <audio ref={userAudioRef} src={userAudioUrl} className="hidden" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function MobilePracticeModal({
  phrase,
  uiLanguage,
  onClose,
  onScore,
}: {
  phrase: TeacherPhrase
  uiLanguage: 'zh' | 'en'
  onClose: () => void
  onScore: (score: number) => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end bg-black/50 p-4 lg:hidden"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[80vh] w-full overflow-y-auto rounded-2xl bg-white p-4"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">
            {uiLanguage === 'zh' ? '发音训练' : 'Pronunciation Practice'}
          </h3>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-slate-100">
            ✕
          </button>
        </div>
        <PronunciationPanel phrase={phrase} uiLanguage={uiLanguage} onScore={onScore} />
      </motion.div>
    </motion.div>
  )
}
