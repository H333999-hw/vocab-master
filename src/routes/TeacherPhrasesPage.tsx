import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { PronunciationGuideCard } from '@/components/PronunciationGuideCard'
import {
  createRecorderState,
  speakEnglish,
  startRecording,
  stopRecording,
} from '@/lib/audio'
import {
  scorePronunciation,
  alignHeardWords,
  type AccuracySource,
  type ScoreDetails,
  type ScoreDiagnostics,
} from '@/lib/scorer'
import {
  createRecognizer,
  isSpeechRecognitionSupported,
  type SpeechRecognitionResult,
  type SpeechRecognizer,
} from '@/lib/speech'
import {
  filterTeacherPhrases,
  getTeacherCategories,
  type TeacherPhraseFilters,
} from '@/lib/teacherPhrases'
import { cn } from '@/lib/utils'
import {
  exportTeachingToPDF,
  exportTeachingToWord,
  teacherPhraseToDoc,
} from '@/lib/exportTeaching'
import { useTeacherStore } from '@/store/teacherStore'
import type { TeacherGrade, TeacherPhrase, TeacherPhraseCategory, TeacherPhraseDifficulty } from '@/types'
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileDown,
  FileText,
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

  // 双栏布局尺寸：左右宽度、列表高度、训练面板高度，均可在页面内拖动调整
  const layoutRef = useRef<HTMLDivElement>(null)
  const [leftWidth, setLeftWidth] = useState(() => {
    const saved = Number(localStorage.getItem('tp-left-width'))
    return saved >= 28 && saved <= 72 ? saved : 50
  })
  const [leftHeight, setLeftHeight] = useState(() => {
    const saved = Number(localStorage.getItem('tp-left-height'))
    return saved >= 240 ? saved : Math.round(window.innerHeight * 0.68)
  })
  const [rightHeight, setRightHeight] = useState(() => {
    const saved = Number(localStorage.getItem('tp-right-height'))
    return saved >= 300 ? saved : Math.max(360, window.innerHeight - 128)
  })

  useEffect(() => {
    localStorage.setItem('tp-left-width', String(Math.round(leftWidth)))
  }, [leftWidth])

  useEffect(() => {
    localStorage.setItem('tp-left-height', String(Math.round(leftHeight)))
  }, [leftHeight])

  useEffect(() => {
    localStorage.setItem('tp-right-height', String(Math.round(rightHeight)))
  }, [rightHeight])

  // 窗口缩放后把面板高度收回可视范围
  useEffect(() => {
    function onResize() {
      setLeftHeight((h) => Math.min(h, Math.max(240, window.innerHeight - 120)))
      setRightHeight((h) => Math.min(h, Math.max(300, window.innerHeight - 140)))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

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

  /** 通用拖拽：按下手柄后跟随鼠标更新，松开即结束 */
  function beginDrag(event: ReactMouseEvent, cursor: string, onMove: (e: MouseEvent) => void) {
    event.preventDefault()
    document.body.style.cursor = cursor
    document.body.style.userSelect = 'none'
    const stop = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', stop)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', stop)
  }

  function handleColumnDrag(event: ReactMouseEvent) {
    const container = layoutRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    beginDrag(event, 'col-resize', (e) => {
      const next = ((e.clientX - rect.left) / rect.width) * 100
      setLeftWidth(Math.min(72, Math.max(28, next)))
    })
  }

  function handleLeftHeightDrag(event: ReactMouseEvent) {
    const startY = event.clientY
    const startHeight = leftHeight
    beginDrag(event, 'row-resize', (e) => {
      const next = startHeight + (e.clientY - startY)
      setLeftHeight(Math.min(window.innerHeight - 120, Math.max(240, next)))
    })
  }

  function handleRightHeightDrag(event: ReactMouseEvent) {
    const startY = event.clientY
    const startHeight = rightHeight
    beginDrag(event, 'row-resize', (e) => {
      const next = startHeight + (e.clientY - startY)
      setRightHeight(Math.min(window.innerHeight - 140, Math.max(300, next)))
    })
  }

  async function handleExport(kind: 'pdf' | 'word') {
    if (!selectedPhrase) return
    const doc = teacherPhraseToDoc(selectedPhrase, uiLanguage)
    const safe = selectedPhrase.en.replace(/[\\/:*?"<>|]/g, '').slice(0, 40)
    const name = `教师用语-${safe}`
    try {
      if (kind === 'pdf') await exportTeachingToPDF(doc, `${name}.pdf`)
      else await exportTeachingToWord(doc, `${name}.docx`)
    } catch {
      toast('导出失败，请重试', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <HeaderSection
        uiLanguage={uiLanguage}
        onToggleLanguage={() => setUiLanguage(uiLanguage === 'zh' ? 'en' : 'zh')}
        onStartScenario={() => navigate('/teacher-scenario')}
        onOpenGrammar={() => navigate('/teacher-grammar')}
        canExport={Boolean(selectedPhrase)}
        onExportPDF={() => void handleExport('pdf')}
        onExportWord={() => void handleExport('word')}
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
        <div
          ref={layoutRef}
          className="tp-split grid gap-4"
          style={{ '--tp-left-width': `${leftWidth}%` } as CSSProperties}
        >
          <div className="flex min-h-0 flex-col">
            <div
              className="tp-left-list space-y-4"
              style={{ '--tp-left-height': `${leftHeight}px` } as CSSProperties}
            >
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
            <div
              onMouseDown={handleLeftHeightDrag}
              className="mt-2 hidden h-2 cursor-row-resize items-center justify-center rounded bg-slate-100 transition hover:bg-primary-100 lg:flex"
              title="上下拖动调整教师用语列表高度"
              role="separator"
              aria-orientation="horizontal"
            >
              <span className="h-0.5 w-12 rounded bg-slate-300" />
            </div>
          </div>

          <div
            onMouseDown={handleColumnDrag}
            className="hidden cursor-col-resize items-center justify-center rounded bg-slate-100 transition hover:bg-primary-100 lg:flex"
            title="左右拖动调整两栏宽度"
            role="separator"
            aria-orientation="vertical"
          >
            <span className="h-10 w-0.5 rounded bg-slate-300" />
          </div>

          <div className="hidden min-h-0 lg:flex lg:flex-col">
            <div className="sticky top-24 flex flex-col" style={{ height: rightHeight }}>
              <div className="min-h-0 flex-1">
                {selectedPhrase ? (
                  <PronunciationPanel
                    phrase={selectedPhrase}
                    uiLanguage={uiLanguage}
                    onScore={(details) =>
                      addPronunciationScore({
                        phraseId: selectedPhrase.id,
                        score: details.overall,
                        accuracy: details.accuracy ?? undefined,
                        fluency: details.fluency,
                        stress: details.stress,
                        linking: details.linking,
                        thoughtGroups: details.thoughtGroups,
                        createdAt: Date.now(),
                      })
                    }
                  />
                ) : (
                  <Card className="flex h-full flex-col items-center justify-center">
                    <CardContent className="py-12 text-center">
                      <MessageCircle className="mx-auto h-10 w-10 text-slate-300" />
                      <p className="mt-3 text-slate-500">选择一条用语开始发音训练</p>
                    </CardContent>
                  </Card>
                )}
              </div>
              <div
                onMouseDown={handleRightHeightDrag}
                className="mt-2 flex h-2 cursor-row-resize items-center justify-center rounded bg-slate-100 transition hover:bg-primary-100"
                title="上下拖动调整发音训练面板高度"
                role="separator"
                aria-orientation="horizontal"
              >
                <span className="h-0.5 w-12 rounded bg-slate-300" />
              </div>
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
            onScore={(details) =>
              addPronunciationScore({
                phraseId: selectedPhrase.id,
                score: details.overall,
                accuracy: details.accuracy ?? undefined,
                fluency: details.fluency,
                stress: details.stress,
                linking: details.linking,
                thoughtGroups: details.thoughtGroups,
                createdAt: Date.now(),
              })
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
  onOpenGrammar,
  canExport,
  onExportPDF,
  onExportWord,
}: {
  uiLanguage: 'zh' | 'en'
  onToggleLanguage: () => void
  onStartScenario: () => void
  onOpenGrammar: () => void
  canExport: boolean
  onExportPDF: () => void
  onExportWord: () => void
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {uiLanguage === 'zh' ? '教师用语训练' : 'Teacher Language Training'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {uiLanguage === 'zh'
            ? '覆盖初中、高中、大学与全英试讲的课堂用语，含音标、连读与弱读指导'
            : 'Classroom language for junior high, senior high, college and demo lessons, with IPA and linking guidance'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onExportPDF} disabled={!canExport} className="gap-1.5">
          <FileText className="h-4 w-4" />
          {uiLanguage === 'zh' ? '下载 PDF' : 'PDF'}
        </Button>
        <Button variant="outline" onClick={onExportWord} disabled={!canExport} className="gap-1.5">
          <FileDown className="h-4 w-4" />
          {uiLanguage === 'zh' ? '下载 Word' : 'Word'}
        </Button>
        <Button variant="outline" onClick={onToggleLanguage} className="gap-1.5">
          <Languages className="h-4 w-4" />
          {uiLanguage === 'zh' ? 'English' : '中文'}
        </Button>
        <Button variant="outline" onClick={onOpenGrammar} className="gap-1.5">
          <BookOpen className="h-4 w-4" />
          {uiLanguage === 'zh' ? '语法讲解' : 'Grammar'}
          <ArrowRight className="h-4 w-4" />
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
          <Badge key={g} variant="info">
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

/** 根据评分诊断生成句子发音异常的可解释提示 */
function buildPhraseScoreWarning(diag: ScoreDiagnostics): string | null {
  if (!diag.voiceDetected) {
    return '未检测到语音：请确认已允许麦克风权限，录音时清晰、完整地朗读句子（建议 2 秒以上）。'
  }
  if (diag.recognitionAttempted && !diag.recognized) {
    return '已录到语音，但语音识别未返回结果。Chrome 国内网络无法连接识别服务，请改用 Edge 浏览器或开启代理。'
  }
  return null
}

function PronunciationPanel({
  phrase,
  uiLanguage,
  onScore,
}: {
  phrase: TeacherPhrase
  uiLanguage: 'zh' | 'en'
  onScore: (details: ScoreDetails) => void
}) {
  const { toast } = useToast()
  const accent = 'us'
  const [recording, setRecording] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [latestDetails, setLatestDetails] = useState<ScoreDetails | null>(null)
  const [userAudioUrl, setUserAudioUrl] = useState<string | null>(null)
  const [recognizedText, setRecognizedText] = useState<string | null>(null)
  const [scoreWarning, setScoreWarning] = useState<string | null>(null)
  /** 录音降噪（浏览器原生降噪 + 本地高低通滤波） */
  const [denoise, setDenoise] = useState(true)
  const recorderRef = useRef(createRecorderState())
  const recognizerRef = useRef<SpeechRecognizer | null>(null)
  const recognitionResolveRef = useRef<((r: SpeechRecognitionResult | null) => void) | null>(null)
  const recognitionResultRef = useRef<SpeechRecognitionResult | null | undefined>(undefined)
  const userAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    return () => {
      if (userAudioUrl) URL.revokeObjectURL(userAudioUrl)
    }
  }, [userAudioUrl])

  // 切换用语时清空上一次的评分与提示，避免串到新句子
  useEffect(() => {
    setLatestDetails(null)
    setRecognizedText(null)
    setScoreWarning(null)
  }, [phrase.id])

  const heardWords = useMemo(
    () => (recognizedText ? alignHeardWords(phrase.en, recognizedText) : []),
    [recognizedText, phrase.en],
  )

  function playStandard() {
    speakEnglish(phrase.en, accent === 'us' ? 'us' : 'uk')
  }

  function playUserRecording() {
    if (userAudioRef.current && userAudioUrl) {
      userAudioRef.current.currentTime = 0
      void userAudioRef.current.play()
    }
  }

  /** 与录音并行启动语音识别（句子模式 continuous），用于发音准确度评估 */
  function startRecognition() {
    try {
      recognizerRef.current?.abort()
      const recognizer = createRecognizer(accent === 'us' ? 'en-US' : 'en-GB', true)
      if (!recognizer) return
      recognitionResultRef.current = undefined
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
          } else {
            const last = collected[collected.length - 1] ?? ''
            if (!last.includes(text) && !text.includes(last)) {
              collected.push(text)
            }
          }
        }
      }
      // 识别出错时用已收集的文本，不直接放弃
      recognizer.onerror = () => {
        const joined = collected.join(' ').trim()
        finish(
          joined
            ? { transcript: joined, confidence: 0, alternatives: collected }
            : null,
        )
      }
      recognizer.onend = () =>
        finish({ transcript: collected.join(' ').trim(), confidence: 0, alternatives: collected })
      recognizer.start()
      recognizerRef.current = recognizer
    } catch {
      recognizerRef.current = null
    }
  }

  /** 结束识别并等待结果（手机端网络慢，给 8 秒） */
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
      const timer = setTimeout(() => {
        // 超时：用已收集的 interim 文本作为结果
        resolve(null)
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
      setRecognizedText(null)
      setScoreWarning(null)
      recorderRef.current = createRecorderState()
      await startRecording(recorderRef.current, undefined, { denoise })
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
      const recognition = isSpeechRecognitionSupported()
        ? await stopRecognition()
        : undefined
      const { scores, details, diagnostics } = await scorePronunciation(blob, {
        targetText: phrase.en,
        recognition,
      })
      console.log('[教师用语发音诊断]', diagnostics, scores, details)
      setLatestDetails(details)
      setRecognizedText(scores.recognizedText ?? null)
      setScoreWarning(buildPhraseScoreWarning(diagnostics))
      onScore(details)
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
    <Card className="flex h-full flex-col overflow-hidden">
      <CardHeader className="shrink-0">
        <CardTitle className="text-lg">
          {uiLanguage === 'zh' ? '发音训练' : 'Pronunciation Practice'}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-4 overflow-y-auto overscroll-contain [scrollbar-color:rgb(203_213_225)_transparent] [scrollbar-width:thin]">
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
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={denoise}
              disabled={recording}
              onChange={(e) => setDenoise(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary-600"
            />
            {uiLanguage === 'zh' ? '录音降噪（推荐开启）' : 'Noise reduction'}
          </label>
          {analyzing && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <LoadingSpinner size="sm" />
              {uiLanguage === 'zh' ? '正在分析发音……' : 'Analyzing pronunciation...'}
            </div>
          )}
          {latestDetails !== null && !analyzing && (
            <div className="w-full space-y-3">
              <ScoreExplanation source={latestDetails.accuracySource} uiLanguage={uiLanguage} />

              <div className="text-center">
                <p className="text-4xl font-bold text-primary-600">{latestDetails.overall}</p>
                <p className="text-xs text-slate-500">
                  {uiLanguage === 'zh' ? '本次综合评分' : 'Latest Score'}
                </p>
                {latestDetails.accuracySource === 'none' && (
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {uiLanguage === 'zh'
                      ? '未获得识别结果，准确度不计入，其余分项按比例折算'
                      : 'Overall excludes accuracy'}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ScoreBar
                  label={
                    latestDetails.accuracySource === 'recognition'
                      ? uiLanguage === 'zh'
                        ? '准确度'
                        : 'Accuracy'
                      : latestDetails.accuracySource === 'acoustic'
                        ? uiLanguage === 'zh'
                          ? '准确度·估算'
                          : 'Accuracy·est'
                        : uiLanguage === 'zh'
                          ? '准确度·不可用'
                          : 'Accuracy·n/a'
                  }
                  value={latestDetails.accuracy}
                />
                <ScoreBar label={uiLanguage === 'zh' ? '流利度' : 'Fluency'} value={latestDetails.fluency} />
                <ScoreBar label={uiLanguage === 'zh' ? '重读弱读' : 'Stress'} value={latestDetails.stress} />
                <ScoreBar label={uiLanguage === 'zh' ? '连读' : 'Linking'} value={latestDetails.linking} />
                <ScoreBar
                  label={uiLanguage === 'zh' ? '意群读法' : 'Thought Groups'}
                  value={latestDetails.thoughtGroups}
                />
              </div>

              {recognizedText && (
                <div>
                  <p className="text-xs font-semibold text-slate-600">
                    {uiLanguage === 'zh' ? '识别到的内容' : 'Heard'}
                    {latestDetails.accuracy !== null && (
                      <span className="ml-2 font-normal text-emerald-600">
                        {uiLanguage === 'zh'
                          ? `识别准确率 ${latestDetails.accuracy}%`
                          : `${latestDetails.accuracy}% match`}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {heardWords.map((w, i) => (
                      <span
                        key={`${w.word}-${i}`}
                        className={w.status === 'correct' ? 'text-emerald-600' : 'text-red-500'}
                      >
                        {w.word}
                        {i < heardWords.length - 1 ? ' ' : ''}
                      </span>
                    ))}
                  </p>
                </div>
              )}

              {latestDetails.wordMatches.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-600">
                    {uiLanguage === 'zh'
                      ? `逐词比对（${latestDetails.matchedWords}/${latestDetails.totalWords} 命中）`
                      : `Word match (${latestDetails.matchedWords}/${latestDetails.totalWords})`}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {latestDetails.wordMatches.map((m, i) => (
                      <span
                        key={`${m.word}-${i}`}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-xs',
                          m.status === 'correct'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-600 line-through',
                        )}
                      >
                        {m.word}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {latestDetails.paceWpm !== null && (
                <p className="text-[11px] text-slate-500">
                  {uiLanguage === 'zh'
                    ? `语速约 ${latestDetails.paceWpm} 词/分钟 · 停顿占比 ${Math.round(latestDetails.pauseRatio * 100)}%`
                    : `${latestDetails.paceWpm} wpm · pause ${Math.round(latestDetails.pauseRatio * 100)}%`}
                </p>
              )}

              {latestDetails.feedback.length > 0 && (
                <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  {latestDetails.feedback.map((tip, i) => (
                    <li key={i}>· {tip}</li>
                  ))}
                </ul>
              )}

              {scoreWarning && (
                <p className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-600">
                  {uiLanguage === 'zh'
                    ? scoreWarning
                    : 'Speech recognition unavailable. Please use Edge browser for full scoring.'}
                </p>
              )}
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

        <PronunciationGuideCard text={phrase.en} uiLanguage={uiLanguage} />
      </CardContent>
    </Card>
  )
}

/** 评分依据与提高方法说明：解释准确度来源与提升方向 */
function ScoreExplanation({
  source,
  uiLanguage,
}: {
  source: AccuracySource
  uiLanguage: 'zh' | 'en'
}) {
  const zh = {
    title: '评分依据与提高方法',
    formula:
      '综合分 = 准确度 × 30% + 流利度 × 20% + 重读弱读 × 20% + 连读 × 20% + 意群读法 × 10%',
    source:
      source === 'recognition'
        ? '准确度来自语音识别返回的文本：逐词命中率占 75%，整体相似度占 25%；功能词（to / the / a 等）漏读按 0.6 权重扣分。'
        : source === 'acoustic'
          ? '本次语音识别没有返回文本，准确度是按音量与节奏估算的中性值，仅供参考。'
          : '当前浏览器未提供语音识别，无法判断内容对错；准确度不参与计分，其余分项按比例折算。',
    improveTitle: '如何提高准确度：',
    tips: [
      '词尾辅音读完整（-s、-ed、-t/d），不要吞音。',
      '重读名词、动词、形容词，冠词、介词、连词轻读。',
      '按意群停顿，避免逐词蹦读；连读时仍要保留可辨识度。',
      '语速保持 100-160 词/分钟，句末稍作停顿。',
      '使用 Edge 浏览器并保持网络稳定，确保语音识别可用。',
    ],
  }
  const en = {
    title: 'How scoring works',
    formula:
      'Overall = Accuracy 30% + Fluency 20% + Stress 20% + Linking 20% + Thought Groups 10%',
    source:
      source === 'recognition'
        ? 'Accuracy compares the recognized text with the target: word match 75%, overall similarity 25%. Function words weigh 0.6.'
        : source === 'acoustic'
          ? 'No recognized text this time; accuracy is an acoustic estimate for reference only.'
          : 'Speech recognition is unavailable, so accuracy is excluded and the remaining items are rescaled.',
    improveTitle: 'How to improve accuracy:',
    tips: [
      'Finish word-final consonants (-s, -ed, -t/d).',
      'Stress nouns, verbs and adjectives; keep function words light.',
      'Pause by thought groups, not word by word.',
      'Keep a pace of 100-160 words per minute.',
      'Use Edge with a stable network so recognition works.',
    ],
  }
  const t = uiLanguage === 'zh' ? zh : en

  return (
    <details open className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">{t.title}</summary>
      <div className="mt-2 space-y-1.5">
        <p>{t.formula}</p>
        <p>{t.source}</p>
        <p className="font-semibold text-slate-700">{t.improveTitle}</p>
        <ul className="list-inside list-disc space-y-0.5">
          {t.tips.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>
    </details>
  )
}

/** 分项得分条；value 为 null 表示该项无法评分 */
function ScoreBar({ label, value }: { label: string; value: number | null }) {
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
      <div className="mb-1 flex items-baseline justify-between gap-1">
        <span className="truncate text-[11px] text-slate-500">{label}</span>
        <span className="text-xs font-semibold text-slate-700">{value === null ? '—' : value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${value === null ? 0 : Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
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
  onScore: (details: ScoreDetails) => void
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
