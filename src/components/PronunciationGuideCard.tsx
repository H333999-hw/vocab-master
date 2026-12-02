import { useMemo, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { buildPronunciationGuide, explainSentenceGrammar } from '@/lib/pronunciationGuide'
import { cn } from '@/lib/utils'

/** 发音指导：音标、重音、连读、弱读与节奏 */
export function PronunciationGuideCard({
  text,
  uiLanguage,
  defaultOpen = true,
}: {
  text: string
  uiLanguage: 'zh' | 'en'
  defaultOpen?: boolean
}) {
  const guide = useMemo(() => buildPronunciationGuide(text), [text])
  const grammarNotes = useMemo(() => explainSentenceGrammar(text), [text])
  const [open, setOpen] = useState(defaultOpen)

  /** 用浏览器语音合成朗读，帮助听出连读效果 */
  function speakLinked(phrase: string) {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(phrase)
    utterance.lang = 'en-US'
    utterance.rate = 0.9
    window.speechSynthesis.speak(utterance)
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800"
      >
        <span className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-primary-600" />
          {uiLanguage === 'zh' ? '发音指导 · 音标 / 连读 / 弱读 / 意群' : 'Pronunciation Guide'}
        </span>
        <span className="text-xs font-normal text-slate-400">
          {open ? (uiLanguage === 'zh' ? '收起' : 'Hide') : uiLanguage === 'zh' ? '展开' : 'Show'}
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '单词音标（深色为重读实词，浅色为弱读功能词）' : 'Word IPA'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {guide.words.map((w, i) => (
                <span
                  key={`${w.word}-${i}`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs',
                    w.stressed ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  <span className="font-semibold">{w.word}</span>
                  {w.ipa && <span className="font-mono">{w.ipa}</span>}
                  <button
                    type="button"
                    onClick={() => speakLinked(w.word)}
                    className="rounded p-0.5 opacity-60 transition hover:bg-black/5 hover:opacity-100"
                    title={uiLanguage === 'zh' ? '播放单词发音' : 'Play word'}
                    aria-label={uiLanguage === 'zh' ? '播放单词发音' : 'Play word'}
                  >
                    <Volume2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '连读（Linking）' : 'Linking'}
            </p>
            {guide.links.length === 0 ? (
              <p className="text-xs text-slate-400">
                {uiLanguage === 'zh' ? '本句未检测到明显的连读点。' : 'No obvious linking points.'}
              </p>
            ) : (
              <ul className="space-y-1">
                {guide.links.map((l, i) => (
                  <li key={`${l.from}-${l.to}-${i}`} className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs text-blue-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {l.from} + {l.to}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakLinked(`${l.from} ${l.to}`)}
                        className="rounded p-1 text-blue-600 transition hover:bg-blue-100"
                        title={uiLanguage === 'zh' ? '播放连读示范' : 'Play linking'}
                        aria-label={uiLanguage === 'zh' ? '播放连读示范' : 'Play linking'}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-blue-700">
                      {l.fromIpa} + {l.toIpa} → <span className="font-semibold">{l.linkedIpa}</span>
                    </div>
                    <p className="mt-0.5">{l.hint}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '弱读（Weak Forms）' : 'Weak Forms'}
            </p>
            {guide.weakForms.length === 0 ? (
              <p className="text-xs text-slate-400">
                {uiLanguage === 'zh' ? '本句没有需要弱读的功能词。' : 'No weak forms in this sentence.'}
              </p>
            ) : (
              <ul className="space-y-1">
                {guide.weakForms.map((w, i) => (
                  <li
                    key={`${w.word}-${i}`}
                    className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800"
                  >
                    <span className="font-semibold">{w.word}</span>
                    <span className="ml-1 font-mono">{w.weak}</span>
                    <span className="ml-1.5">{w.hint}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '意群划分（Thought Groups）' : 'Thought Groups'}
            </p>
            {guide.thoughtGroups.length <= 1 ? (
              <p className="text-xs text-slate-400">
                {uiLanguage === 'zh' ? '整句作为一个意群连贯朗读。' : 'Read the sentence as one thought group.'}
              </p>
            ) : (
              <ol className="space-y-1">
                {guide.thoughtGroups.map((g, i) => (
                  <li
                    key={`${g.text}-${i}`}
                    className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800"
                  >
                    <span className="font-semibold">{i + 1}.</span>
                    <span className="ml-1.5 font-medium">{g.text}</span>
                    <span className="ml-1.5 text-emerald-600">— {g.hint}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '节奏与停顿' : 'Rhythm & Pausing'}
            </p>
            <ul className="list-inside list-disc space-y-1 text-xs text-slate-600">
              <li>{guide.rhythmTip}</li>
              <li>{guide.pauseTip}</li>
            </ul>
            {guide.missingIpa.length > 0 && (
              <p className="mt-1 text-[11px] text-slate-400">
                {uiLanguage === 'zh' ? '暂无音标数据的词：' : 'No IPA: '}
                {guide.missingIpa.join('、')}
              </p>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">
              {uiLanguage === 'zh' ? '句子语法讲解' : 'Grammar'}
            </p>
            <ul className="space-y-1">
              {grammarNotes.map((note, i) => (
                <li
                  key={`${note.label}-${i}`}
                  className="rounded-md bg-violet-50 px-2.5 py-1.5 text-xs text-violet-800"
                >
                  <span className="font-semibold">{note.label}</span>
                  <span className="ml-1.5">{note.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
