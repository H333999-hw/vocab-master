import type { VocabItem, WordEntry } from '@/types'

function statusText(status: string): string {
  const map: Record<string, string> = {
    new: 'New',
    learning: 'Learning',
    needsReview: 'Needs Review',
    mastered: 'Mastered',
  }
  return map[status] ?? status
}

export async function exportVocabToPDF(items: Array<{ item: VocabItem; word: WordEntry }>): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  doc.setFontSize(16)
  doc.text('My Vocabulary List', 14, 20)

  let y = 30
  doc.setFontSize(10)
  doc.text(`Total: ${items.length} words`, 14, y)
  y += 10

  items.forEach(({ item, word }, index) => {
    if (y > 270) {
      doc.addPage()
      y = 20
    }
    const statusLabel = statusText(item.status)
    const line1 = `${index + 1}. ${word.word}  ${word.ipaUs ?? ''}`
    const line2 = `Status: ${statusLabel}  |  Added: ${new Date(item.addedAt).toLocaleDateString('zh-CN')}`
    const meaning = word.definitions.map((d) => `${d.pos}. ${d.meaning}`).join('; ')

    doc.setFontSize(12)
    doc.text(line1, 14, y)
    y += 6
    doc.setFontSize(9)
    doc.text(line2, 14, y)
    y += 5
    doc.text(`Meaning: ${meaning}`, 14, y, { maxWidth: 180 })
    y += 12
  })

  doc.save('vocabulary-list.pdf')
}

export async function exportVocabToExcel(items: Array<{ item: VocabItem; word: WordEntry }>): Promise<void> {
  const XLSX = await import('xlsx')
  const rows = items.map(({ item, word }, index) => ({
    No: index + 1,
    Word: word.word,
    'IPA (US)': word.ipaUs ?? '',
    'IPA (UK)': word.ipaUk ?? '',
    Definitions: word.definitions.map((d) => `${d.pos}. ${d.meaning}`).join('\n'),
    Phrases: word.phrases.map((p) => `${p.text} - ${p.translation}`).join('\n'),
    Status: statusText(item.status),
    'Added At': new Date(item.addedAt).toLocaleString('zh-CN'),
    Notes: item.customNotes ?? '',
  }))

  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Vocabulary')
  XLSX.writeFile(workbook, 'vocabulary-list.xlsx')
}
