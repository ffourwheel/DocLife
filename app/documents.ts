export const categories = [
  { id: "home", label: "บ้าน" },
  { id: "car", label: "รถยนต์" },
  { id: "finance", label: "การเงิน" },
  { id: "health", label: "สุขภาพ" },
  { id: "uncategorized", label: "ยังไม่จัดหมวด" },
] as const

export type Category = (typeof categories)[number]["id"]
export type FileType = "PDF" | "DOCX"
export type Theme = "light" | "dark"

export type Document = {
  id: string
  title: string
  filename: string
  type: FileType
  category: Category
  addedOn: string
  dueOn?: string
  excerpt?: string
  fileUrl?: string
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
  const text = [document.title, document.filename, document.excerpt].join(" ").normalize("NFC").toLowerCase()
  return terms.every((term) => text.includes(term))
}

export function sampleDocuments(today: string): Document[] {
  const dateAt = (days: number) =>
    new Date(Date.parse(today) + days * millisecondsPerDay).toISOString().slice(0, 10)

  return [
    {
      id: "car-insurance",
      title: "กรมธรรม์ประกันรถ",
      filename: "ประกันรถ-2569.pdf",
      type: "PDF",
      category: "car",
      addedOn: dateAt(-2),
      dueOn: dateAt(5),
      excerpt: "กรมธรรม์ประกันภัยรถยนต์ เลขอ้างอิง INS-2026-014 ครอบคลุมความเสียหายต่อตัวรถและบุคคลภายนอก",
    },
    {
      id: "lease",
      title: "สัญญาเช่าบ้าน",
      filename: "สัญญาเช่าบ้าน.docx",
      type: "DOCX",
      category: "home",
      addedOn: dateAt(-4),
      dueOn: dateAt(13),
      excerpt: "สัญญาเช่าที่พักอาศัย ระบุระยะเวลาเช่า เงินประกัน และเงื่อนไขการต่อสัญญา",
    },
    {
      id: "repair",
      title: "ใบเสร็จค่าซ่อมรถ",
      filename: "ใบเสร็จค่าซ่อมรถ.pdf",
      type: "PDF",
      category: "car",
      addedOn: dateAt(-8),
      excerpt: "ใบเสร็จรับเงิน QT-2026-011 รายการเปลี่ยนคอมเพรสเซอร์เครื่องปรับอากาศและค่าแรง",
    },
    {
      id: "health",
      title: "เอกสารตรวจสุขภาพ",
      filename: "ผลตรวจสุขภาพ.docx",
      type: "DOCX",
      category: "health",
      addedOn: dateAt(-10),
      excerpt: "สรุปการตรวจสุขภาพประจำปีและกำหนดนัดติดตามผล",
    },
    {
      id: "utilities",
      title: "ใบแจ้งค่าไฟ",
      filename: "ใบแจ้งค่าไฟ.pdf",
      type: "PDF",
      category: "finance",
      addedOn: dateAt(-12),
      dueOn: dateAt(-3),
      excerpt: "ใบแจ้งค่าไฟฟ้าประจำเดือน พร้อมเลขอ้างอิงสำหรับชำระเงิน",
    },
  ]
}
