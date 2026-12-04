"use client"

import { CalendarDays, ChevronLeft, ChevronRight, Database, Download, FileText, House, Pencil, Search, Tag, UserRound, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { formatDate, type Document, type DocumentLocation } from "../documents"
import { useArchive } from "./archive-provider"
import { fileSize, IndexStatus } from "./document-controls"
import { DocumentEditForm } from "./document-edit-form"
import { SearchHighlight } from "./search-highlight"
import { Badge, Button, EmptyState, PageHeading } from "./ui"

type PreviewLocation = DocumentLocation & { hasNext: boolean }

function DocumentViewer({ entry, position, location, query, filterParams }: {
  entry: Document; position?: number; location?: PreviewLocation; query: string; filterParams: string
}) {
  if (entry.type === "DOCX") {
    if (!location) return <section className="card info-panel"><h2>ตัวอย่าง DOCX</h2><p>
      {entry.indexStatus === "pending" ? "ตัวอย่างจะแสดงเมื่ออ่านเอกสารเสร็จ" : "ไม่มีข้อความสำหรับตำแหน่งนี้ ดาวน์โหลดไฟล์เพื่อเปิดต้นฉบับ"}
    </p></section>
    function linkTo(next: number) {
      const params = new URLSearchParams(filterParams)
      params.set("position", String(next))
      return `/documents/${entry.id}?${params}`
    }
    return <section className="card info-panel docx-preview" aria-label="ตัวอย่าง DOCX">
      <h2>ตัวอย่าง DOCX</h2>
      <div className="docx-preview-navigation">
        <Badge tone="teal">{location.label}</Badge>
        <nav aria-label="ตำแหน่งในไฟล์ DOCX">
          {location.position > 1 && <Link aria-label="ตำแหน่งก่อนหน้า" className="button button-secondary" href={linkTo(location.position - 1)}><ChevronLeft size={18} /></Link>}
          {location.hasNext && <Link aria-label="ตำแหน่งถัดไป" className="button button-secondary" href={linkTo(location.position + 1)}><ChevronRight size={18} /></Link>}
        </nav>
      </div>
      {location.heading && <h3>{location.heading}</h3>}
      <p className="docx-preview-text"><SearchHighlight text={location.text} query={query} /></p>
    </section>
  }
  const page = Math.min(position ?? 1, entry.pageCount ?? 1)
  return (
    <section className="card viewer" aria-label="ไฟล์ต้นฉบับ PDF">
      <iframe className="native-pdf" src={entry.fileUrl + "#page=" + page} title={entry.title} />
    </section>
  )
}

function InfoRow({ icon: Icon, name, children }: { icon: LucideIcon; name: string; children: ReactNode }) {
  return <div className="info-row"><dt><Icon size={20} aria-hidden="true" />{name}</dt><dd>{children}</dd></div>
}

const failureHelp = {
  storage: "ระบบอ่านไฟล์ต้นฉบับจากที่เก็บไฟล์ไม่ได้ หากดาวน์โหลดไม่ได้ ให้ติดต่อผู้ดูแลเพื่อตรวจสอบไฟล์ต้นฉบับ",
  unreadable: "ระบบอ่านโครงสร้างหรือข้อความในไฟล์ไม่ได้ ลองเปิดต้นฉบับแล้วบันทึกเป็น PDF หรือ DOCX ใหม่ก่อนอัปโหลด",
  limit: "ข้อความมีขนาดเกินขีดจำกัด ลองแบ่งต้นฉบับเป็นหลายไฟล์แล้วอัปโหลดใหม่",
  interrupted: "การอ่านไฟล์หยุดก่อนเสร็จหลายครั้ง ลองอัปโหลดเป็นเอกสารใหม่ หรือติดต่อผู้ดูแลหากยังเกิดปัญหา",
  processor: "โปรแกรมอ่านไฟล์ไม่พร้อมใช้งาน ติดต่อผู้ดูแลเพื่อตรวจสอบระบบก่อนอัปโหลดใหม่",
}

function IndexHelp({ entry }: { entry: Document }) {
  if (entry.indexStatus === "pending") return <p>ออกจากหน้านี้ได้ ระบบจะอ่านไฟล์ต่อเบื้องหลัง</p>
  if (entry.indexStatus === "partial") return <p>ไม่พบข้อความที่อ่านได้ {entry.unreadablePages} จาก {entry.pageCount} หน้า</p>
  if (entry.indexStatus === "name-only") return <p>{entry.type === "PDF" ? "ไม่พบข้อความใน PDF ไฟล์อาจเป็นภาพสแกน" : "ไม่พบข้อความใน DOCX"} ยังเปิดหรือดาวน์โหลดต้นฉบับได้</p>
  if (entry.indexStatus === "failed") return <p>{failureHelp[entry.indexError ?? "unreadable"]}</p>
}

function DocumentInfo({ entry, location, excerpt, query }: {
  entry: Document; location?: PreviewLocation; excerpt?: string; query: string
}) {
  const { categoryName } = useArchive()
  return (
    <aside className="document-info">
      <section className="card info-panel"><h2>ข้อมูลเอกสาร</h2>
        <dl>
          <InfoRow icon={FileText} name="ชื่อไฟล์">{entry.filename}</InfoRow>
          <InfoRow icon={Database} name="ขนาดไฟล์">{fileSize(entry.size)}</InfoRow>
          <InfoRow icon={UserRound} name="ผู้อัปโหลด">{entry.uploadedBy ?? "—"}</InfoRow>
          <InfoRow icon={Tag} name="หมวดหมู่">{categoryName(entry.category)}</InfoRow>
          <InfoRow icon={CalendarDays} name="วันที่อัปโหลด">{formatDate(entry.addedOn)}</InfoRow>
          <InfoRow icon={CalendarDays} name="ครบกำหนด">{entry.dueOn ? formatDate(entry.dueOn) : "—"}</InfoRow>
          <InfoRow icon={Search} name="สถานะการอ่าน"><IndexStatus entry={entry} /><div className="index-help"><IndexHelp entry={entry} /></div></InfoRow>
          {entry.note && <InfoRow icon={FileText} name="หมายเหตุ"><span className="document-note">{entry.note}</span></InfoRow>}
        </dl>
      </section>
      {excerpt && location && <section className="card info-panel"><h2>ข้อความที่พบ</h2><div className="excerpt-box">
        <Badge tone="teal">{location.label}</Badge>
        <p><SearchHighlight text={excerpt} query={query} /></p>
      </div></section>}
    </aside>
  )
}

export function DocumentDetails({ id, position, location, excerpt, query, filterParams }: {
  id: string; position?: number; location?: PreviewLocation; excerpt?: string; query: string; filterParams: string
}) {
  const { documents } = useArchive()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const entry = documents.find((item) => item.id === id)
  const wasPending = useRef(entry?.indexStatus === "pending")
  const status = entry?.indexStatus
  useEffect(() => {
    if (wasPending.current && (status === "indexed" || status === "partial")) router.refresh()
    wasPending.current = status === "pending"
  }, [router, status])
  const back = filterParams ? `/?${filterParams}` : "/"

  if (!entry) return <><PageHeading title="ไม่พบเอกสาร" /><EmptyState><Link className="text-link" href={back}>กลับไปยังคลังเอกสาร</Link></EmptyState></>

  return (
    <>
      <nav className="breadcrumb" aria-label="เส้นทาง"><Link href={back}><House size={19} /><ChevronRight size={16} />คลังเอกสาร</Link></nav>
      <PageHeading title={entry.title}>
        {entry.canEdit && <Button variant="secondary" className="document-edit-button" onClick={() => setEditing(true)}><Pencil size={19} />แก้ไขข้อมูล</Button>}
        <a className="button button-primary" href={entry.fileUrl + "?download=1"}><Download size={19} />ดาวน์โหลด</a>
      </PageHeading>
      <div className="detail-columns"><DocumentViewer entry={entry} position={position} location={location} query={query} filterParams={filterParams} />
        <DocumentInfo entry={entry} location={location} excerpt={excerpt} query={query} /></div>
      {entry.canEdit && editing && <DocumentEditForm entry={entry} onClose={() => setEditing(false)} />}
    </>
  )
}
