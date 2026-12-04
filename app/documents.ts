export type ArchiveCategory = { id: string; label: string }
export const uncategorizedCategoryId = "uncategorized"
export const maxCategoryNameLength = 80
export type FileType = "PDF" | "DOCX"
export type Theme = "light" | "dark"
export const maxDocumentBytes = 25 * 1024 * 1024
export const maxPdfPages = 100
export const maxDocumentTitleLength = 200
export const maxDocumentNoteLength = 2000
export const maxSearchQueryLength = 200

export const indexStatusLabel = {
  pending: "กำลังประมวลผล",
  indexed: "ค้นเนื้อหาได้",
  partial: "ค้นได้บางหน้า",
  "name-only": "ค้นได้เฉพาะชื่อ",
  failed: "อ่านไม่สำเร็จ",
} as const

export type IndexStatus = keyof typeof indexStatusLabel
export type IndexError = "storage" | "unreadable" | "limit" | "interrupted" | "processor"
export type DocumentIndex = { indexStatus: IndexStatus; indexError?: IndexError; unreadablePages?: number }
export type DocumentLocation = { position: number; label: string; heading?: string; text: string }
export type DocumentSearchResult = Document & { matchText: string; location?: Pick<DocumentLocation, "position" | "label" | "heading"> }

export function isDocumentTitle(value: string) {
  return value.length > 0 && value.length <= maxDocumentTitleLength && !/[\x00-\x1f\x7f]/.test(value)
}

export function isArchiveCategoryId(value: string) {
  return /^[a-z0-9-]{1,64}$/.test(value)
}

export function isDocumentId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
}

export function documentFileUrl(id: string) {
  return "/api/documents/" + id + "/file"
}

export type Document = DocumentIndex & {
  id: string
  title: string
  filename: string
  type: FileType
  category: string
  addedOn: string
  dueOn?: string
  fileUrl: string
  uploadedBy?: string
  size?: number
  note?: string
  canEdit: boolean
  pageCount?: number
}

const millisecondsPerDay = 86_400_000
const thaiDate = new Intl.DateTimeFormat("th-TH", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
})
const isoDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok", dateStyle: "short" })

export function bangkokDate(date: Date) {
  return isoDate.format(date)
}

export function formatDate(date: string) {
  return thaiDate.format(new Date(date))
}

export function daysUntil(date: string, today: string) {
  return (Date.parse(date) - Date.parse(today)) / millisecondsPerDay
}

export function matchesQuery(document: Document, query: string) {
  const terms = query.normalize("NFC").toLowerCase().trim().split(/\s+/)
  const text = [document.title, document.filename, document.note]
    .join(" ").normalize("NFC").toLowerCase()
  return terms.every((term) => text.includes(term))
}
