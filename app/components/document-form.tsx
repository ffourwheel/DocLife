"use client"

import { Plus, Upload, X } from "lucide-react"
import { useRef, useState } from "react"
import { maxDocumentBytes, maxDocumentTitleLength, maxPdfPages, uncategorizedCategoryId, type Document } from "../documents"
import { useArchive } from "./archive-provider"
import { CategoryForm } from "./category-form"
import { CategorySelect, fileSize } from "./document-controls"
import { Button, FileIcon, Modal } from "./ui"

export function DocumentForm({ onClose, onUploaded }: { onClose: () => void; onUploaded: () => void }) {
  const { role, setDocuments } = useArchive()
  const input = useRef<HTMLInputElement>(null)
  const attempt = useRef<{ file: File; metadata: string; id: string }>(null)
  const [file, setFile] = useState<File>()
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState(uncategorizedCategoryId)
  const [dueOn, setDueOn] = useState("")
  const [error, setError] = useState("")
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [addingCategory, setAddingCategory] = useState(false)

  function pickFile(nextFile?: File) {
    if (!nextFile || uploading) return
    if (!/\.(pdf|docx)$/i.test(nextFile.name)) {
      setError("เลือกไฟล์ PDF หรือ DOCX")
      return
    }
    if (nextFile.size === 0 || nextFile.size > maxDocumentBytes) {
      setError("ไฟล์ต้องมีขนาดมากกว่า 0 และไม่เกิน 25 MB")
      return
    }
    setError("")
    setFile(nextFile)
    if (!title) setTitle(nextFile.name.replace(/\.[^.]+$/, ""))
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (uploading) return
    const displayTitle = title.trim()
    if (!displayTitle) { setError("กรอกชื่อเอกสาร"); return }
    if (!file) { setError("เลือกไฟล์ที่ต้องการอัปโหลด"); return }

    const metadata = JSON.stringify([displayTitle, category, dueOn])
    if (attempt.current?.file !== file || attempt.current.metadata !== metadata) {
      attempt.current = { file, metadata, id: crypto.randomUUID() }
    }
    const payload = new FormData()
    payload.set("file", file)
    payload.set("filename", file.name)
    payload.set("id", attempt.current.id)
    payload.set("title", displayTitle)
    payload.set("category", category)
    payload.set("dueOn", dueOn)

    setUploading(true)
    setError("")
    try {
      const response = await fetch("/api/documents", { method: "POST", body: payload })
      const result = await response.json()
      if (!response.ok || !result.document) {
        setError(result.error ?? "อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง")
        return
      }
      const uploaded: Document = result.document
      setDocuments((documents) => [uploaded, ...documents.filter((document) => document.id !== uploaded.id)])
      onUploaded()
      onClose()
    } catch {
      setError("อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง")
    } finally {
      setUploading(false)
    }
  }

  return <>
    <Modal title="อัปโหลดเอกสาร" onClose={onClose} busy={uploading}>
      <form className="field-stack" onSubmit={save} aria-busy={uploading}>
        <div className={`upload-area ${dragging ? "is-dragging" : ""}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); pickFile(event.dataTransfer.files[0]) }}>
          <Upload size={30} aria-hidden="true" /><strong>ลากไฟล์มาวางที่นี่</strong>
          <input ref={input} type="file" hidden accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => { pickFile(event.target.files?.[0]); event.target.value = "" }} />
          <Button variant="secondary" onClick={() => input.current?.click()} disabled={uploading}>เลือกไฟล์</Button>
          <small>PDF หรือ DOCX · สูงสุด 25 MB · PDF ไม่เกิน {maxPdfPages} หน้า</small>
        </div>
        {file && <div className="chosen-file">
          <FileIcon type={/\.pdf$/i.test(file.name) ? "PDF" : "DOCX"} />
          <span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span>
          <button className="icon-button" type="button" aria-label="นำไฟล์ออก" disabled={uploading} onClick={() => setFile(undefined)}><X size={18} /></button>
        </div>}
        <label className="field">ชื่อเอกสาร <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={maxDocumentTitleLength} required disabled={uploading} /></label>
        <div className="field">
          <span>หมวดหมู่</span>
          <div className="upload-category-controls">
            <CategorySelect value={category} onChange={setCategory} disabled={uploading} />
            {role === "admin" && <button type="button" className="text-link" disabled={uploading} onClick={() => setAddingCategory(true)}>
              <Plus size={18} aria-hidden="true" />เพิ่มหมวดหมู่
            </button>}
          </div>
        </div>
        <label className="field">วันครบกำหนด <small>(ไม่บังคับ)</small><input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} disabled={uploading} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={uploading}>ยกเลิก</Button>
          <Button type="submit" disabled={uploading}>{uploading ? "กำลังอัปโหลด…" : "อัปโหลดเอกสาร"}</Button>
        </div>
      </form>
    </Modal>
    {addingCategory && <CategoryForm onClose={() => setAddingCategory(false)} onSaved={(saved) => setCategory(saved.id)} />}
  </>
}
