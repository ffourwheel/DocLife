"use client"

import { CalendarDays, ChevronRight, Database, Download, FileText, House, Pencil, Search, Tag, UserRound, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { formatDate, type Document } from "../documents"
import { useArchive } from "./archive-provider"
import { fileSize, IndexStatus } from "./document-controls"
import { DocumentEditForm } from "./document-edit-form"
import { Badge, Button, EmptyState, PageHeading } from "./ui"

function DocumentViewer({ entry, position }: { entry: Document; position?: number }) {
  if (entry.type === "DOCX") {
    return <section className="card info-panel"><h2>ไฟล์ต้นฉบับ DOCX</h2><p>ดาวน์โหลดไฟล์เพื่อเปิดในโปรแกรมอ่านเอกสาร</p></section>
  }
  const page = Math.max(1, Math.min(position ?? entry.position ?? 1, entry.pageCount ?? 1))
  return (
    <section className="card viewer" aria-label="ไฟล์ต้นฉบับ PDF">
      <iframe className="native-pdf" src={entry.fileUrl + "#page=" + page} title={entry.title} />
    </section>
  )
}

function InfoRow({ icon: Icon, name, children }: { icon: LucideIcon; name: string; children: ReactNode }) {
  return <div className="info-row"><dt><Icon size={20} aria-hidden="true" />{name}</dt><dd>{children}</dd></div>
}

function DocumentInfo({ entry }: { entry: Document }) {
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
          <InfoRow icon={Search} name="สถานะการอ่าน"><IndexStatus entry={entry} /></InfoRow>
          {entry.note && <InfoRow icon={FileText} name="หมายเหตุ"><span className="document-note">{entry.note}</span></InfoRow>}
        </dl>
      </section>
      {entry.excerpt && <section className="card info-panel"><h2>ข้อความที่พบ</h2><div className="excerpt-box">
        {entry.position && <Badge tone="teal">{entry.type === "PDF" ? "หน้า" : "ย่อหน้า"} {entry.position}</Badge>}
        <p>{entry.excerpt}</p>
      </div></section>}
    </aside>
  )
}

export function DocumentDetails({ id, position }: { id: string; position?: number }) {
  const { documents } = useArchive()
  const [editing, setEditing] = useState(false)
  const entry = documents.find((item) => item.id === id)

  if (!entry) return <><PageHeading title="ไม่พบเอกสาร" /><EmptyState><Link className="text-link" href="/">กลับไปยังคลังเอกสาร</Link></EmptyState></>

  return (
    <>
      <nav className="breadcrumb" aria-label="เส้นทาง"><Link href="/"><House size={19} /><ChevronRight size={16} />คลังเอกสาร</Link></nav>
      <PageHeading title={entry.title}>
        {entry.canEdit && <Button variant="secondary" className="document-edit-button" onClick={() => setEditing(true)}><Pencil size={19} />แก้ไขข้อมูล</Button>}
        <a className="button button-primary" href={entry.fileUrl + "?download=1"}><Download size={19} />ดาวน์โหลด</a>
      </PageHeading>
      <div className="detail-columns"><DocumentViewer entry={entry} position={position} /><DocumentInfo entry={entry} /></div>
      {entry.canEdit && editing && <DocumentEditForm entry={entry} onClose={() => setEditing(false)} />}
    </>
  )
}
