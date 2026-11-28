"use client"

import { Upload, X } from "lucide-react"
import { useRef, useState } from "react"
import type { Document } from "../documents"
import { useArchive } from "./archive-provider"
import { CategorySelect, fileSize } from "./document-controls"
import { Button, FileIcon, Modal } from "./ui"

const maxFileSize = 25 * 1024 * 1024

export function DocumentForm({ entry, onClose }: { entry?: Document; onClose: () => void }) {
  const { today, displayName, setDocuments } = useArchive()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [title, setTitle] = useState(entry?.title ?? "")
  const [category, setCategory] = useState(entry?.category ?? "uncategorized")
  const [dueOn, setDueOn] = useState(entry?.dueOn ?? "")
  const [note, setNote] = useState(entry?.note ?? "")
  const [error, setError] = useState("")
  const [dragging, setDragging] = useState(false)

  function pickFile(nextFile?: File) {
    if (!nextFile) return
    if (!/\.(pdf|docx)$/i.test(nextFile.name)) {
      setError("เลือกไฟล์ PDF หรือ DOCX")
      return
    }
    if (nextFile.size === 0 || nextFile.size > maxFileSize) {
      setError("ไฟล์ต้องมีขนาดมากกว่า 0 และไม่เกิน 25 MB")
      return
    }
    setError("")
    setFile(nextFile)
    if (!title && !entry) setTitle(nextFile.name.replace(/\.[^.]+$/, ""))
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) { setError("กรอกชื่อเอกสาร"); return }
    const data = { title: title.trim(), category, dueOn: dueOn || undefined, note: note.trim() || undefined }
    if (entry) {
      setDocuments((documents) => documents.map((document) => document.id === entry.id ? { ...document, ...data } : document))
    } else {
      if (!file) { setError("เลือกไฟล์ที่ต้องการอัปโหลด"); return }
      const newEntry: Document = {
        ...data, id: crypto.randomUUID(), filename: file.name, size: file.size, addedOn: today,
        uploadedBy: displayName, type: /\.pdf$/i.test(file.name) ? "PDF" : "DOCX",
        fileUrl: URL.createObjectURL(file.slice(0, file.size, /\.pdf$/i.test(file.name) ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
      }
      setDocuments((documents) => [newEntry, ...documents])
    }
    onClose()
  }

  return (
    <Modal title={entry ? "แก้ไขข้อมูลเอกสาร" : "อัปโหลดเอกสาร"} onClose={onClose}>
      <form className="field-stack" onSubmit={save}>
        {!entry && <>
          <div className={`upload-area ${dragging ? "is-dragging" : ""}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); pickFile(event.dataTransfer.files[0]) }}>
            <Upload size={30} aria-hidden="true" /><strong>ลากไฟล์มาวางที่นี่</strong>
            <input ref={input} type="file" hidden accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(event) => { pickFile(event.target.files?.[0]); event.target.value = "" }} />
            <Button variant="secondary" onClick={() => input.current?.click()}>เลือกไฟล์</Button>
            <small>PDF หรือ DOCX · สูงสุด 25 MB</small>
          </div>
          {file && <div className="chosen-file">
            <FileIcon type={/\.pdf$/i.test(file.name) ? "PDF" : "DOCX"} />
            <span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span>
            <button className="icon-button" type="button" aria-label="นำไฟล์ออก" onClick={() => setFile(undefined)}><X size={18} /></button>
          </div>}
        </>}
        <label className="field">ชื่อเอกสาร <input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
        <label className="field">หมวดหมู่ <CategorySelect value={category} onChange={setCategory} /></label>
        <label className="field">วันครบกำหนด <small>(ไม่บังคับ)</small><input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></label>
        {entry && <label className="field">หมายเหตุ <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} /></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><Button variant="secondary" onClick={onClose}>ยกเลิก</Button><Button type="submit">{entry ? "บันทึกข้อมูล" : "อัปโหลดเอกสาร"}</Button></div>
      </form>
    </Modal>
  )
}
