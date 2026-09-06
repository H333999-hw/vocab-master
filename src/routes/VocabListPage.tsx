import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { exportVocabToExcel, exportVocabToPDF } from '@/lib/export'
import { useAppStore } from '@/store/appStore'
import type { VocabItem, VocabStatus, WordEntry } from '@/types'
import {
  BookOpen,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Search,
  Square,
  Trash2,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { useVocab, getVocabWordEntries } from '@/hooks/useVocab'
import { useEffect } from 'react'

const statusOptions: { value: VocabStatus | 'all'; label: string; variant: 'default' | 'success' | 'warning' | 'info' }[] = [
  { value: 'all', label: '全部', variant: 'default' },
  { value: 'new', label: '新词', variant: 'info' },
  { value: 'learning', label: '学习中', variant: 'warning' },
  { value: 'needsReview', label: '需复习', variant: 'warning' },
  { value: 'mastered', label: '已掌握', variant: 'success' },
]

export default function VocabListPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { vocabItems } = useVocab()
  const removeFromVocab = useAppStore((s) => s.removeFromVocab)
  const updateVocabStatus = useAppStore((s) => s.updateVocabStatus)

  const [wordMap, setWordMap] = useState<Map<string, WordEntry>>(new Map())
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<VocabStatus | 'all'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    async function load() {
      const words = await getVocabWordEntries(vocabItems)
      const map = new Map(words.map((w) => [w.id, w]))
      setWordMap(map)
    }
    void load()
  }, [vocabItems])

  const filtered = useMemo(() => {
    return vocabItems
      .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
      .filter((item) => {
        const word = wordMap.get(item.wordId)
        if (!search.trim()) return true
        return (
          word?.word.toLowerCase().includes(search.toLowerCase()) ||
          word?.definitions.some((d) => d.meaning.toLowerCase().includes(search.toLowerCase()))
        )
      })
  }, [vocabItems, statusFilter, search, wordMap])

  const toggleSelect = (wordId: string) => {
    const next = new Set(selected)
    if (next.has(wordId)) next.delete(wordId)
    else next.add(wordId)
    setSelected(next)
  }

  const toggleSelectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map((i) => i.wordId)))
    }
  }

  async function handleDelete(wordId: string) {
    await removeFromVocab(wordId)
    setSelected((prev) => {
      const next = new Set(prev)
      next.delete(wordId)
      return next
    })
    toast('已删除', 'info')
  }

  async function handleBatchDelete() {
    if (selected.size === 0) return
    await Promise.all([...selected].map((id) => removeFromVocab(id)))
    setSelected(new Set())
    toast(`已删除 ${selected.size} 个单词`, 'info')
  }

  async function handleStatusChange(wordId: string, status: VocabStatus) {
    await updateVocabStatus(wordId, status)
    toast('状态已更新', 'success')
  }

  function handleExportPDF() {
    const data = filtered
      .map((item) => ({ item, word: wordMap.get(item.wordId) }))
      .filter((d): d is { item: VocabItem; word: WordEntry } => Boolean(d.word))
    exportVocabToPDF(data)
  }

  function handleExportExcel() {
    const data = filtered
      .map((item) => ({ item, word: wordMap.get(item.wordId) }))
      .filter((d): d is { item: VocabItem; word: WordEntry } => Boolean(d.word))
    exportVocabToExcel(data)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">单词表</h1>
          <p className="mt-1 text-sm text-slate-500">共 {vocabItems.length} 个单词，按添加时间倒序排列</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportPDF} className="gap-1.5">
            <FileText className="h-4 w-4" />
            导出 PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5">
            <FileSpreadsheet className="h-4 w-4" />
            导出 Excel
          </Button>
          <Button size="sm" onClick={() => navigate('/training')} className="gap-1.5">
            <GraduationCap className="h-4 w-4" />
            去训练
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={toggleSelectAll}
                className="flex items-center gap-2 text-sm font-medium text-slate-700"
              >
                {selected.size === filtered.length && filtered.length > 0 ? (
                  <CheckSquare className="h-5 w-5 text-primary-600" />
                ) : (
                  <Square className="h-5 w-5 text-slate-400" />
                )}
                全选
              </button>
              {selected.size > 0 && (
                <Button variant="danger" size="sm" onClick={handleBatchDelete} className="gap-1.5">
                  <Trash2 className="h-4 w-4" />
                  删除 {selected.size} 个
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="搜索单词或释义"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 sm:w-56"
                />
              </div>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as VocabStatus | 'all')}
                className="sm:w-36"
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-10 w-10" />}
              title="单词表为空"
              description="在查词页面添加单词后，它们会出现在这里。"
              action={<Button onClick={() => navigate('/search')}>去查词</Button>}
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const word = wordMap.get(item.wordId)
                if (!word) return null
                return (
                  <motion.div
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    key={item.wordId}
                    className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-primary-300 sm:flex-row sm:items-center"
                  >
                    <button
                      onClick={() => toggleSelect(item.wordId)}
                      className="hidden sm:block"
                    >
                      {selected.has(item.wordId) ? (
                        <CheckSquare className="h-5 w-5 text-primary-600" />
                      ) : (
                        <Square className="h-5 w-5 text-slate-400" />
                      )}
                    </button>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSelect(item.wordId)}
                          className="sm:hidden"
                        >
                          {selected.has(item.wordId) ? (
                            <CheckSquare className="h-5 w-5 text-primary-600" />
                          ) : (
                            <Square className="h-5 w-5 text-slate-400" />
                          )}
                        </button>
                        <span
                          className="cursor-pointer text-lg font-semibold text-slate-900 hover:text-primary-600"
                          onClick={() => navigate(`/search/${encodeURIComponent(word.word)}`)}
                        >
                          {word.word}
                        </span>
                        <span className="font-mono text-sm text-slate-500">{word.ipaUs}</span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="mt-1 line-clamp-1 text-sm text-slate-600">
                        {word.definitions.map((d) => d.meaning).join('; ')}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        添加于 {new Date(item.addedAt).toLocaleDateString('zh-CN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select
                        value={item.status}
                        onChange={(e) => handleStatusChange(item.wordId, e.target.value as VocabStatus)}
                        className="h-8 w-32 text-xs"
                      >
                        {statusOptions
                          .filter((o) => o.value !== 'all')
                          .map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                      </Select>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(item.wordId)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StatusBadge({ status }: { status: VocabStatus }) {
  const map: Record<VocabStatus, { label: string; variant: 'default' | 'success' | 'warning' | 'info' }> = {
    new: { label: '新词', variant: 'info' },
    learning: { label: '学习中', variant: 'warning' },
    needsReview: { label: '需复习', variant: 'warning' },
    mastered: { label: '已掌握', variant: 'success' },
  }
  const { label, variant } = map[status]
  return <Badge variant={variant}>{label}</Badge>
}
