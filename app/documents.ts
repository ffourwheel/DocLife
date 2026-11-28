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

export type Document = {
  id: string
  title: string
  filename: string
  type: FileType
  category: string
  addedOn: string
  dueOn?: string
  excerpt?: string
  fileUrl?: string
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

export function sampleDocuments(today: string): Document[] {
  const dateAt = (days: number) =>
    new Date(Date.parse(today) + days * millisecondsPerDay).toISOString().slice(0, 10)

  return [
    {
      id: "repair-quote",
      title: "ใบเสนอราคาซ่อมแอร์รถ",
      filename: "ใบเสนอราคาซ่อมแอร์รถ.pdf",
      type: "PDF",
      category: "car",
      addedOn: dateAt(-1),
      dueOn: dateAt(-1),
      reference: "เลขอ้างอิง: QT-2501-0345",
      excerpt: "รายการซ่อม: เปลี่ยนคอมเพรสเซอร์เครื่องปรับอากาศ พร้อมน้ำยาแอร์และค่าแรงติดตั้ง",
      position: 2,
      pageCount: 3,
      uploadedBy: "พัชรพล ชัยกุล",
      size: 401408,
    },
    {
      id: "car-insurance",
      title: "กรมธรรม์ประกันรถยนต์",
      filename: "ประกันรถ-2569.pdf",
      type: "PDF",
      category: "car",
      addedOn: dateAt(-2),
      dueOn: dateAt(0),
      reference: "เลขกรมธรรม์: MT-89273456",
      uploadedBy: "อรุณี ศิริไพศาล",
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
      reference: "เลขสัญญา: RH-2024-017",
      uploadedBy: "พัชรพล ชัยกุล",
      excerpt: "สัญญาเช่าที่พักอาศัย ระบุระยะเวลาเช่า เงินประกัน และเงื่อนไขการต่อสัญญา",
    },
    {
      id: "utilities",
      title: "ใบแจ้งค่าไฟ",
      filename: "ใบแจ้งค่าไฟ.pdf",
      type: "PDF",
      category: "finance",
      addedOn: dateAt(-12),
      dueOn: dateAt(-3),
      reference: "เลขที่ใบแจ้ง: MEA-6801-778899",
      excerpt: "ใบแจ้งค่าไฟฟ้าประจำเดือน พร้อมเลขอ้างอิงสำหรับชำระเงิน",
    },
    {
      id: "air-manual",
      title: "คู่มือเครื่องปรับอากาศ",
      filename: "คู่มือเครื่องปรับอากาศ.docx",
      type: "DOCX",
      category: "home",
      addedOn: dateAt(-18),
      reference: "รุ่น: AC-18VT",
      excerpt: "คู่มือการใช้งานเครื่องปรับอากาศ การทำความสะอาดแผ่นกรอง และการตรวจเช็กตามระยะ",
      position: 3,
    },
  ]
}
