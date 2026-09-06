import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { getBookById, loadBookWords, VOCABULARY_BOOKS } from '@/lib/vocabularyBooks'
import { normalizeWord } from '@/lib/utils'
import { useAppStore } from '@/store/appStore'
import type { VocabularyBookCategory, WordEntry } from '@/types'
import {
  ArrowLeft,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  Search,
  Trophy,
} from 'lucide-react'

const categoryLabels: Record<VocabularyBookCategory, string> = {
  exam: '考试',
  school: '学段',
  professional: '专业',
}

const categoryIcons: Record<VocabularyBookCategory, typeof Trophy> = {
  exam: Trophy,
  school: GraduationCap,
  professional: Briefcase,
}

const PAGE_SIZE = 30

export default function BooksPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const addToVocab = useAppStore((s) => s.addToVocab)
  const isInVocab = useAppStore((s) => s.isInVocab)

  const [selectedBookId, setSelectedBookId] = useState<string | null>(null)
  const [words, setWords] = useState<WordEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)

  const selectedBook = selectedBookId ? getBookById(selectedBookId) : null

  useEffect(() => {
    if (!selectedBookId) {
      setWords([])
      return
    }
    let cancelled = false
    setLoading(true)
    setPage(0)
    setSearch('')
    void loadBookWords(selectedBookId).then((result) => {
      if (cancelled) return
      setWords(result)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [selectedBookId])

  const filteredWords = useMemo(() => {
    if (!search.trim()) return words
    const q = normalizeWord(search)
    return words.filter(
      (w) =>
        normalizeWord(w.word).includes(q) ||
        w.definitions.some((d) => normalizeWord(d.meaning).includes(q) || (d.translation && normalizeWord(d.translation).includes(q))),
    )
  }, [words, search])

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const pageWords = filteredWords.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  function handleAddToVocab(word: WordEntry) {
    void addToVocab(word).then(() => toast(`已添加"${word.word}"到单词表`, 'success'))
  }

  function handleWordClick(word: WordEntry) {
    navigate(`/search/${encodeURIComponent(word.word)}`)
  }

  if (selectedBook) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <button
              type="button"
              onClick={() => setSelectedBookId(null)}
              className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              返回词书列表
            </button>
            <h1 className="text-2xl font-bold text-slate-900">{selectedBook.name}</h1>
            <p className="text-sm text-slate-500">{selectedBook.description}</p>
          </div>
          <Badge variant="info">{categoryLabels[selectedBook.category]}</Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder={`搜索 ${selectedBook.name}...`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              className="pl-9"
            />
          </div>
          <span className="whitespace-nowrap text-sm text-slate-500">
            {filteredWords.length} 词
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner />
          </div>
        ) : pageWords.length === 0 ? (
          <EmptyState icon={<Search className="h-10 w-10" />} title="未找到匹配单词" description="尝试调整搜索关键词" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pageWords.map((word) => {
                const inVocab = isInVocab(word.id)
                return (
                  <Card key={word.id} className="transition-shadow hover:shadow-md">
                    <CardContent className="p-4">
                      <div className="mb-2 flex items-start justify-between">
                        <button
                          type="button"
                          onClick={() => handleWordClick(word)}
                          className="text-left text-lg font-semibold text-slate-900 hover:text-primary-600"
                        >
                          {word.word}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddToVocab(word)}
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                            inVocab ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                          aria-label={inVocab ? '已添加' : '添加到单词表'}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      {(word.ipaUs || word.ipaUk) && (
                        <p className="mb-2 font-mono text-xs text-slate-400">
                          {word.ipaUs ?? word.ipaUk}
                        </p>
                      )}
                      <div className="space-y-1">
                        {word.definitions.slice(0, 2).map((def, idx) => (
                          <div key={idx} className="text-sm">
                            <Badge variant="default" className="mr-1.5 text-xs">
                              {def.pos}
                            </Badge>
                            <span className="text-slate-600">{def.translation ?? def.meaning}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={currentPage === 0}
                  className="gap-1"
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一页
                </Button>
                <span className="text-sm text-slate-500">
                  {currentPage + 1} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={currentPage >= totalPages - 1}
                  className="gap-1"
                >
                  下一页
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">词书库</h1>
        <p className="text-sm text-slate-500">选择词书浏览单词，添加到单词表进行学习</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {VOCABULARY_BOOKS.map((book) => {
          const Icon = categoryIcons[book.category]
          return (
            <Card
              key={book.id}
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => setSelectedBookId(book.id)}
            >
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-5 w-5 text-primary-600" />
                    <CardTitle>{book.name}</CardTitle>
                  </div>
                  <Badge variant="info">{categoryLabels[book.category]}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">{book.description}</p>
                <p className="mt-2 text-xs text-slate-400">{book.nameEn}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
