import type { GrammarLesson, TeacherPhrase } from '@/types'

/** 导出语言：双语 / 仅中文 / 仅英文 */
export type ExportLang = 'zh' | 'en' | 'both'

export interface ExportSection {
  heading?: string
  items: string[]
}

/** 通用导出文档结构，语法讲解与教师用语共用 */
export interface ExportDoc {
  title: string
  subtitle?: string
  sections: ExportSection[]
}

const PAGE_W = 210
const PAGE_H = 297
const WORD_FONT = 'Microsoft YaHei'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** 把导出内容拼成用于截图的中文友好 HTML */
function buildHtml(doc: ExportDoc): string {
  const heading = 'margin:18px 0 8px;font-size:16px;color:#1e40af;border-left:4px solid #2563eb;padding-left:8px;'
  const item = 'margin:0 0 8px;font-size:13px;line-height:1.7;color:#334155;white-space:pre-wrap;'
  const sections = doc.sections
    .map((sec) => {
      const h = sec.heading ? `<h2 style="${heading}">${escapeHtml(sec.heading)}</h2>` : ''
      const items = sec.items.map((it) => `<p style="${item}">${escapeHtml(it)}</p>`).join('')
      return h + items
    })
    .join('')
  const sub = doc.subtitle
    ? `<p style="margin:6px 0 16px;font-size:13px;color:#64748b;">${escapeHtml(doc.subtitle)}</p>`
    : ''
  return `<div style="padding:32px;font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#fff;">
    <h1 style="margin:0;font-size:22px;color:#0f172a;">${escapeHtml(doc.title)}</h1>${sub}${sections}
  </div>`
}

/** 将画布按 A4 高度切分为多页写入 PDF */
async function canvasToPdf(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const imgData = canvas.toDataURL('image/png')
  const imgH = (canvas.height * PAGE_W) / canvas.width
  let left = imgH - PAGE_H
  pdf.addImage(imgData, 'PNG', 0, 0, PAGE_W, imgH)
  while (left > 0) {
    pdf.addPage()
    pdf.addImage(imgData, 'PNG', 0, left - imgH, PAGE_W, imgH)
    left -= PAGE_H
  }
  pdf.save(filename)
}

/** 导出中文 PDF：用 html2canvas 渲染后转 PDF，避免 jsPDF 中文乱码 */
export async function exportTeachingToPDF(doc: ExportDoc, filename: string): Promise<void> {
  const html2canvas = (await import('html2canvas')).default
  const holder = document.createElement('div')
  holder.style.cssText = 'position:absolute;left:-10000px;top:0;width:794px;background:#fff;'
  holder.innerHTML = buildHtml(doc)
  document.body.appendChild(holder)
  try {
    const canvas = await html2canvas(holder, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
    })
    await canvasToPdf(canvas, filename)
  } finally {
    holder.remove()
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** 导出真正的 .docx 文档（按需加载 docx 库） */
export async function exportTeachingToWord(doc: ExportDoc, filename: string): Promise<void> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx')
  const children = [
    new Paragraph({ text: doc.title, heading: HeadingLevel.HEADING_1 }),
    ...(doc.subtitle
      ? [new Paragraph({ children: [new TextRun({ text: doc.subtitle, italics: true, font: WORD_FONT })] })]
      : []),
    ...doc.sections.flatMap((sec) => [
      ...(sec.heading
        ? [new Paragraph({ text: sec.heading, heading: HeadingLevel.HEADING_2 })]
        : []),
      ...sec.items.map(
        (it) =>
          new Paragraph({
            children: [new TextRun({ text: it, font: WORD_FONT, size: 22 })],
            spacing: { after: 100 },
          }),
      ),
    ]),
  ]
  const document = new Document({ sections: [{ properties: {}, children }] })
  const blob = await Packer.toBlob(document)
  downloadBlob(blob, filename)
}

/** 语法知识点 → 导出文档 */
export function grammarLessonToDoc(lesson: GrammarLesson, lang: ExportLang): ExportDoc {
  const zh = lang !== 'en'
  const en = lang !== 'zh'
  const pick = (c: string, e: string) => (zh && en ? `${c}\n${e}` : zh ? c : e)
  const sections: ExportSection[] = [
    { heading: zh ? '定义' : 'Definition', items: [pick(lesson.summary, lesson.summaryEn)] },
    {
      heading: zh ? '讲解要点' : 'Key Points',
      items: lesson.explanation.map((p, i) => pick(p, lesson.explanationEn[i] ?? '')),
    },
  ]
  if (lesson.mistakes?.length) {
    sections.push({ heading: zh ? '常见错误' : 'Common Mistakes', items: lesson.mistakes })
  }
  sections.push({
    heading: zh ? '口语练习' : 'Speaking Practice',
    items: lesson.practice.map((p) => (zh ? `${p.en}\n${p.zh}` : p.en)),
  })
  return {
    title: en ? `${lesson.title}（${lesson.titleEn}）` : lesson.title,
    subtitle: lesson.formula,
    sections,
  }
}

/** 教师用语 → 导出文档 */
export function teacherPhraseToDoc(phrase: TeacherPhrase, lang: ExportLang): ExportDoc {
  const zh = lang !== 'en'
  const sections: ExportSection[] = [
    { heading: zh ? '课堂用语' : 'Phrase', items: zh ? [phrase.en, phrase.zh] : [phrase.en] },
    { heading: zh ? '使用场景' : 'Scenario', items: [phrase.scenario] },
  ]
  if (phrase.tips.length) sections.push({ heading: zh ? '教学提示' : 'Tips', items: phrase.tips })
  if (phrase.cautions.length) {
    sections.push({ heading: zh ? '注意事项' : 'Cautions', items: phrase.cautions })
  }
  return { title: phrase.en, subtitle: zh ? phrase.zh : undefined, sections }
}
