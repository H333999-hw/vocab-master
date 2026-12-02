import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { fuzzySearch } from '@/lib/fuzz'
import { lookupWord, loadStarterData } from '@/lib/dictionary'
import { fetchDictionaryNet, type DictNetDefinition, type DictNetPronunciation } from '@/lib/dictionaryNet'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/appStore'
import type { WordEntry } from '@/types'
import {
  Bookmark,
  BookmarkCheck,
  ChevronRight,
  ExternalLink,
  Globe,
  Play,
  Search,
  Volume2,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

export default function SearchPage() {
  const { word } = useParams<{ word?: string }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const accent = useAppStore((s) => s.accent)
  const setAccent = useAppStore((s) => s.setAccent)
  const addToVocab = useAppStore((s) => s.addToVocab)
  const removeFromVocab = useAppStore((s) => s.removeFromVocab)
  const isInVocab = useAppStore((s) => s.isInVocab)

  const [query, setQuery] = useState(word ?? '')
  const [entry, setEntry] = useState<WordEntry | null>(null)
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<WordEntry[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [dictNetDefs, setDictNetDefs] = useState<DictNetDefinition[]>([])
  const [dictNetPhonetics, setDictNetPhonetics] = useState<DictNetPronunciation[]>([])
  const [dictNetLoading, setDictNetLoading] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const dictNetAudioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    if (word) {
      setQuery(word)
      void loadWord(word)
    }
  }, [word])

  useEffect(() => {
    if (!word) {
      setDictNetDefs([])
      setDictNetPhonetics([])
      return
    }
    let cancelled = false
    setDictNetLoading(true)
    void fetchDictionaryNet(word).then((result) => {
      if (cancelled) return
      setDictNetDefs(result?.definitions ?? [])
      setDictNetPhonetics(result?.phonetics ?? [])
      setDictNetLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [word])

  function playDictNetAudio(url: string) {
    try {
      if (dictNetAudioRef.current) {
        dictNetAudioRef.current.pause()
      }
      const audio = new Audio(url)
      dictNetAudioRef.current = audio
      void audio.play().catch(() => toast('播放发音失败', 'error'))
    } catch {
      toast('播放发音失败', 'error')
    }
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function loadWord(w: string) {
    setLoading(true)
    const result = await lookupWord(w)
    setEntry(result)
    setLoading(false)
    setShowSuggestions(false)
  }

  async function handleSearch(e?: React.FormEvent) {
    e?.preventDefault()
    if (!query.trim()) return
    navigate(`/search/${encodeURIComponent(query.trim())}`)
  }

  async function handleInputChange(value: string) {
    setQuery(value)
    if (value.trim().length >= 2) {
      const results = await fuzzySearch(value, 8)
      setSuggestions(results)
      setShowSuggestions(true)
    } else {
      setSuggestions([])
      setShowSuggestions(false)
    }
  }

  async function playAudio() {
    const url = accent === 'us' ? entry?.audioUsUrl : entry?.audioUkUrl
    if (url) {
      try {
        const audio = new Audio(url)
        await audio.play()
        return
      } catch {
        // MP3 播放失败，降级到语音合成
      }
    }
    speakText(entry?.word)
  }

  function speakText(text: string | undefined) {
    if (!text) return
    if (!('speechSynthesis' in window)) {
      toast('当前浏览器不支持语音合成', 'error')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = accent === 'us' ? 'en-US' : 'en-GB'
    utterance.rate = 0.85
    // 手机端：优先选择匹配的英文 voice，避免无声音
    const voices = window.speechSynthesis.getVoices()
    const matchLang = accent === 'us' ? 'en-US' : 'en-GB'
    const voice = voices.find((v) => v.lang === matchLang)
      || voices.find((v) => v.lang.startsWith('en'))
    if (voice) utterance.voice = voice
    window.speechSynthesis.speak(utterance)
  }

  async function handleToggleVocab() {
    if (!entry) return
    if (isInVocab(entry.id)) {
      await removeFromVocab(entry.id)
      toast('已从单词表移除', 'info')
    } else {
      await addToVocab(entry)
      toast('已添加到单词表', 'success')
    }
  }

  const currentIpa = accent === 'us' ? entry?.ipaUs : entry?.ipaUk

  return (
    <div className="space-y-6">
      <div className="text-center md:text-left">
        <h1 className="text-2xl font-bold text-slate-900">单词查询</h1>
        <p className="mt-1 text-sm text-slate-500">搜索单词，查看音标、释义、例句与讲解视频</p>
      </div>

      <div ref={searchRef} className="relative">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => query.trim().length >= 2 && setShowSuggestions(true)}
              placeholder="输入英文单词，例如：vocabulary"
              className="pl-10"
            />
          </div>
          <Button type="submit" size="lg">
            搜索
          </Button>
        </form>

        <AnimatePresence>
          {showSuggestions && suggestions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute z-20 mt-2 w-full rounded-xl border border-slate-200 bg-white py-2 shadow-lg"
            >
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigate(`/search/${encodeURIComponent(s.word)}`)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-900">{s.word}</span>
                  <span className="max-w-[70%] truncate text-sm text-slate-500">
                    {s.definitions[0]?.meaning}
                  </span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {loading && (
        <div className="py-12">
          <LoadingSpinner />
        </div>
      )}

      {!loading && !entry && word && (
        <div className="space-y-4">
          {(dictNetLoading || dictNetDefs.length > 0 || dictNetPhonetics.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  {dictNetLoading ? `${word} - 正在从 Dictionary.net 加载...` : `${word} - Dictionary.net 中文释义`}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {dictNetLoading ? (
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <LoadingSpinner size="sm" />
                    正在加载...
                  </div>
                ) : (
                  <>
                    {dictNetPhonetics.length > 0 && (
                      <div className="mb-4 flex flex-wrap items-center gap-4 border-b border-slate-200 pb-3">
                        {dictNetPhonetics.map((ph, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-xs font-medium text-slate-500">{ph.accent}</span>
                            <span className="font-mono text-sm text-slate-800">{ph.phonetic}</span>
                            {ph.audioUrl && (
                              <button
                                type="button"
                                onClick={() => playDictNetAudio(ph.audioUrl!)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-600 text-white transition-colors hover:bg-primary-700"
                                aria-label={`播放 ${ph.accent} 发音`}
                              >
                                <Volume2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="space-y-2">
                      {dictNetDefs.map((def, idx) => (
                        <div key={idx} className="flex gap-2 text-slate-700">
                          <Badge variant="info">{def.pos}</Badge>
                          <span>{def.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {dictNetDefs.length === 0 && !dictNetLoading && (
            <EmptyState
              icon={<Search className="h-10 w-10" />}
              title="未找到该单词"
              description={`未找到 "${word}" 的相关结果。请检查拼写，或尝试使用下方翻译工具。`}
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <a
                    href={`https://www.dictionary.net/zh/dictionary/${encodeURIComponent(word)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white transition-colors hover:bg-primary-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Dictionary.net
                  </a>
                  <a
                    href="https://fanyi.youdao.com/?msclkid=0ee0313362f7110a867f5ba619370b4b#/AITranslate?keyfrom=aibingvip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    有道翻译
                  </a>
                  <a
                    href={`https://dict.cnki.net/index?word=${encodeURIComponent(word)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    CNKI 翻译
                  </a>
                  <a
                    href="https://manfenyufa.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    满分语法
                  </a>
                </div>
              }
            />
          )}
        </div>
      )}

      {!loading && entry && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <Card>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-3xl font-bold text-slate-900">{entry.word}</h2>
                  <div className="mt-2 flex items-center gap-3 text-lg text-slate-600">
                    <span className="font-mono">{currentIpa ?? entry.ipaUs ?? entry.ipaUk}</span>
                    <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        onClick={() => setAccent('us')}
                        className={cn(
                          'rounded-md px-2 py-0.5 text-xs font-medium transition-colors',
                          accent === 'us' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500',
                        )}
                      >
                        美音
                      </button>
                      <button
                        onClick={() => setAccent('uk')}
                        className={cn(
                          'rounded-md px-2 py-0.5 text-xs font-medium transition-colors',
                          accent === 'uk' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500',
                        )}
                      >
                        英音
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={playAudio}
                    className="gap-1.5"
                  >
                    <Volume2 className="h-4 w-4" />
                    发音
                  </Button>
                  <a
                    href={`https://www.dictionary.net/zh/dictionary/${encodeURIComponent(entry.word)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3 text-sm font-medium text-white transition-colors hover:bg-primary-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Dictionary.net
                  </a>
                  <a
                    href="https://fanyi.youdao.com/?msclkid=0ee0313362f7110a867f5ba619370b4b#/AITranslate?keyfrom=aibingvip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    有道翻译
                  </a>
                  <a
                    href={`https://dict.cnki.net/index?word=${encodeURIComponent(entry.word)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    CNKI 翻译
                  </a>
                  <Button
                    variant={isInVocab(entry.id) ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={handleToggleVocab}
                    className="gap-1.5"
                  >
                    {isInVocab(entry.id) ? (
                      <>
                        <BookmarkCheck className="h-4 w-4" />
                        已收藏
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-4 w-4" />
                        加入单词表
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {entry.definitions.map((def, idx) => (
                  <div key={idx} className="flex gap-2 text-slate-700">
                    <Badge variant="default">{def.pos}</Badge>
                    <span>{def.meaning}</span>
                    {def.translation && (
                      <span className="text-slate-500">{def.translation}</span>
                    )}
                  </div>
                ))}
              </div>

              {(dictNetLoading || dictNetDefs.length > 0 || dictNetPhonetics.length > 0) && (
                <div className="rounded-lg bg-slate-50 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Globe className="h-4 w-4" />
                    Dictionary.net 中文释义
                  </h3>
                  {dictNetLoading ? (
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <LoadingSpinner size="sm" />
                      正在从 Dictionary.net 加载...
                    </div>
                  ) : (
                    <>
                      {dictNetPhonetics.length > 0 && (
                        <div className="mb-3 flex flex-wrap items-center gap-3 border-b border-slate-200 pb-3">
                          {dictNetPhonetics.map((ph, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="text-xs font-medium text-slate-500">{ph.accent}</span>
                              <span className="font-mono text-sm text-slate-800">{ph.phonetic}</span>
                              {ph.audioUrl && (
                                <button
                                  type="button"
                                  onClick={() => playDictNetAudio(ph.audioUrl!)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary-600 text-white transition-colors hover:bg-primary-700"
                                  aria-label={`播放 ${ph.accent} 发音`}
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="space-y-2">
                        {dictNetDefs.map((def, idx) => (
                          <div key={idx} className="flex gap-2 text-slate-700">
                            <Badge variant="info">{def.pos}</Badge>
                            <span>{def.meaning}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="rounded-lg bg-slate-50 p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Globe className="h-4 w-4" />
                  常用搭配
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {entry.phrases.map((phrase) => (
                    <div
                      key={phrase.id}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                    >
                      <div className="font-medium text-slate-900">{phrase.text}</div>
                      <div className="text-sm text-slate-500">{phrase.translation}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">典型例句</h3>
                <div className="space-y-3">
                  {entry.examples.map((ex) => (
                    <div key={ex.id} className="rounded-lg border-l-4 border-primary-500 bg-slate-50 p-3">
                      <div className="flex items-start gap-2">
                        <p className="flex-1 text-slate-900">{ex.en}</p>
                        <button
                          onClick={() => speakText(ex.en)}
                          className="mt-0.5 rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                          aria-label="朗读例句"
                          title="朗读例句"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{ex.zh}</p>
                    </div>
                  ))}
                </div>
              </div>

              {entry.videoId && <VideoCard videoId={entry.videoId} word={entry.word} />}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {!loading && !entry && !word && <StarterWords onSelect={(w) => navigate(`/search/${w}`)} />}
    </div>
  )
}

function VideoCard({ videoId, word }: { videoId: string; word: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-black">
      <div className="aspect-video w-full">
        <iframe
          title={`${word} explanation video`}
          src={`https://www.youtube.com/embed/${videoId}?rel=0`}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
      <div className="flex items-center justify-between bg-slate-900 px-4 py-3">
        <span className="text-sm font-medium text-white">讲解视频：{word}</span>
        <a
          href={`https://www.youtube.com/watch?v=${videoId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-slate-300 hover:text-white"
        >
          <Play className="h-3 w-3" />
          在 YouTube 观看
        </a>
      </div>
    </div>
  )
}

function StarterWords({ onSelect }: { onSelect: (word: string) => void }) {
  const [words, setWords] = useState<WordEntry[]>([])

  useEffect(() => {
    loadStarterData().then((data) => setWords(data.slice(0, 12)))
  }, [])

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-700">推荐高频词</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {words.map((word) => (
          <button
            key={word.id}
            onClick={() => onSelect(word.word)}
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:border-primary-300 hover:bg-primary-50"
          >
            <span className="font-medium text-slate-900">{word.word}</span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  )
}
