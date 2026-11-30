export const categories = [
  { id: "home", label: "บ้าน" },
  { id: "car", label: "รถยนต์" },
  { id: "finance", label: "การเงิน" },
  { id: "health", label: "สุขภาพ" },
  { id: "uncategorized", label: "ยังไม่จัดหมวด" },
] as const

export type ArchiveCategory = { id: string; label: string }
export type FileType = "PDF" | "DOCX"
export type Theme = "light" | "dark"
export const maxDocumentBytes = 25 * 1024 * 1024
export const maxPdfPages = 100

export function isDocumentId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
}

export function documentFileUrl(id: string) {
  return "/api/documents/" + id + "/file"
}

export type Document = {
  id: string
  title: string
  filename: string
  type: FileType
  category: string
  addedOn: string
  dueOn?: string
  excerpt?: string
  fileUrl: string
  reference?: string
  uploadedBy?: string
  size?: number
  note?: string
  position?: number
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
  const text = [document.title, document.filename, document.reference, document.excerpt, document.note]
    .join(" ").normalize("NFC").toLowerCase()
  return terms.every((term) => text.includes(term))
}
