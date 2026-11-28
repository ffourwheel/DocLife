"use client"

import { CalendarDays, CarFront, ChevronLeft, ChevronRight, Database, Download, FileText, House, Minus, Pencil, Plus, Search, Tag, UserRound, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { formatDate, type Document } from "../documents"
import { useArchive } from "./archive-provider"
import { fileSize, IndexStatus } from "./document-controls"
import { DocumentForm } from "./document-form"
import { Badge, Button, EmptyState, PageHeading, Select } from "./ui"

const quoteItems = [
  ["น้ำยาแอร์ R134a", "ชุด", "1,200.00"],
  ["เปลี่ยนคอมเพรสเซอร์เครื่องปรับอากาศ", "ชุด", "12,500.00"],
  ["ค่าแรงติดตั้งและตรวจเช็กระบบ", "งาน", "1,200.00"],
]

function SampleQuote({ entry, page }: { entry: Document; page: number }) {
  return (
    <>
      <header className="quote-header">
        <div className="quote-business"><CarFront size={38} /><div><h3>อู่ธนา ออโต้แอร์</h3><small>เขตลาดยาว เขตจตุจักร กรุงเทพฯ 10900<br />โทร. 02-555-0148</small></div></div>
        <div><h3>ใบเสนอราคา</h3><p>{entry.reference}</p><p>วันที่ {formatDate(entry.addedOn)}</p></div>
      </header>
      {page === 2 ? <>
        <p><strong>เรียน</strong> คุณพัชรพล ชัยกุล<br /><strong>เรื่อง</strong> เสนอราคาซ่อมระบบปรับอากาศรถยนต์</p>
        <p>ตามที่ท่านได้นำรถเข้าตรวจเช็กระบบปรับอากาศ ทางอู่ขอเสนอรายละเอียดงานซ่อมและค่าใช้จ่ายดังนี้</p>
        <table className="quote-table">
          <thead><tr><th scope="col">ลำดับ</th><th scope="col">รายการ</th><th scope="col">จำนวน</th><th scope="col">หน่วย</th><th scope="col">ราคาต่อหน่วย</th><th scope="col">จำนวนเงิน</th></tr></thead>
          <tbody>{quoteItems.map(([description, unit, price], index) =>
            <tr key={description}><td>{index + 1}</td><td>{index === 1 ? <mark>{description}</mark> : description}</td><td>1</td><td>{unit}</td><td>{price}</td><td>{price}</td></tr>)}</tbody>
          <tfoot>
            <tr><th colSpan={5} scope="row">รวมเป็นเงิน</th><td>14,900.00</td></tr>
            <tr><th colSpan={5} scope="row">ภาษีมูลค่าเพิ่ม 7%</th><td>1,043.00</td></tr>
            <tr><th colSpan={5} scope="row">รวมทั้งสิ้น (บาท)</th><td>15,943.00</td></tr>
          </tfoot>
        </table>
        <p><strong>หมายเหตุ</strong><br />ราคาประเมินอาจเปลี่ยนตามสภาพอะไหล่จริง กรุณายืนยันราคาก่อนเริ่มงาน</p>
      </> : <><h3>{page === 1 ? "ข้อมูลการตรวจเช็ก" : "เงื่อนไขการรับประกัน"}</h3>
        <p>{page === 1 ? "ตรวจเช็กระบบปรับอากาศรถยนต์และประเมินค่าอะไหล่ตามสภาพการใช้งาน" : "รับประกันอะไหล่ 6 เดือน หรือ 10,000 กม. แล้วแต่อย่างใดถึงก่อน"}</p></>}
    </>
  )
}

function DocumentViewer({ entry, position }: { entry: Document; position?: number }) {
  const totalPages = entry.pageCount ?? 1
  const [page, setPage] = useState(Math.max(1, Math.min(position ?? entry.position ?? 1, totalPages)))
  const [zoom, setZoom] = useState(100)
  const zoomLevels = [75, 100, 125, 150]
  const zoomIndex = zoomLevels.indexOf(zoom)
  const isUploadedPdf = entry.type === "PDF" && entry.fileUrl

  if (isUploadedPdf) return <section className="card viewer" aria-label="ตัวอย่าง PDF"><iframe className="native-pdf" src={entry.fileUrl} title={entry.title} /></section>

  return (
    <section className="card viewer" aria-label="ตัวอย่างเอกสาร">
      <div className="viewer-controls">
        {entry.type === "PDF" ? <div className="viewer-control-group">
          <button className="icon-button" type="button" aria-label="หน้าก่อนหน้า" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={21} /></button>
          <span>หน้า {page} / {totalPages}</span>
          <button className="icon-button" type="button" aria-label="หน้าถัดไป" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight size={21} /></button>
        </div> : <strong>ข้อความเอกสาร DOCX</strong>}
        <div className="viewer-control-group">
          <button className="icon-button" type="button" aria-label="ย่อ" disabled={zoomIndex === 0} onClick={() => setZoom(zoomLevels[zoomIndex - 1])}><Minus size={18} /></button>
          <Select label="ขนาดการแสดงผล" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
            {zoomLevels.map((level) => <option key={level} value={level}>{level}%</option>)}
          </Select>
          <button className="icon-button" type="button" aria-label="ขยาย" disabled={zoomIndex === zoomLevels.length - 1} onClick={() => setZoom(zoomLevels[zoomIndex + 1])}><Plus size={18} /></button>
        </div>
      </div>
      <div className="viewer-canvas"><article className="viewer-paper" style={{ width: `${zoom}%`, fontSize: `${zoom * 0.13}px` }}>
        {entry.id === "repair-quote" ? <SampleQuote entry={entry} page={page} /> :
          <><h3>{entry.title}</h3><p>{entry.excerpt ?? "ยังไม่มีข้อความตัวอย่างสำหรับเอกสารนี้"}</p></>}
      </article></div>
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
          {entry.note && <InfoRow icon={FileText} name="หมายเหตุ">{entry.note}</InfoRow>}
        </dl>
      </section>
      {entry.excerpt && <section className="card info-panel"><h2>ข้อความที่พบ</h2><div className="excerpt-box">
        {entry.position && <Badge tone="teal">{entry.type === "PDF" ? "หน้า" : "ย่อหน้า"} {entry.position}</Badge>}
        <p>{entry.id === "repair-quote" ? <mark>{quoteItems[1][0]}</mark> : entry.excerpt}</p>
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
        <Button variant="secondary" onClick={() => setEditing(true)}><Pencil size={18} />แก้ไขข้อมูล</Button>
        {entry.fileUrl ? <a className="button button-primary" href={entry.fileUrl} download={entry.filename}><Download size={19} />ดาวน์โหลด</a> :
          <Button disabled title="เอกสารตัวอย่างไม่มีไฟล์ต้นฉบับ"><Download size={19} />ดาวน์โหลด</Button>}
      </PageHeading>
      <div className="detail-columns"><DocumentViewer entry={entry} position={position} /><DocumentInfo entry={entry} /></div>
      {editing && <DocumentForm entry={entry} onClose={() => setEditing(false)} />}
    </>
  )
}
