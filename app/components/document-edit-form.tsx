"use client"

import { useState, type FormEvent } from "react"
import { maxDocumentNoteLength, maxDocumentTitleLength, type Document } from "../documents"
import { useArchive } from "./archive-provider"
import { CategorySelect } from "./document-controls"
import { Button, Modal } from "./ui"

export function DocumentEditForm({ entry, onClose }: { entry: Document; onClose: () => void }) {
  const { setDocuments } = useArchive()
  const [title, setTitle] = useState(entry.title)
  const [category, setCategory] = useState(entry.category)
  const [note, setNote] = useState(entry.note ?? "")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    setError("")
    setSaving(true)
    try {
      const response = await fetch(`/api/documents/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, note }),
      })
      const result: { document?: Document; error?: string } = await response.json()
      if (!response.ok || !result.document) {
        setError(result.error ?? "บันทึกข้อมูลเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง")
        return
      }

      const updated = result.document
      setDocuments((current) => current.map((item) => item.id === updated.id ? updated : item))
      onClose()
    } catch {
      setError("บันทึกข้อมูลเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="แก้ไขข้อมูลเอกสาร" onClose={onClose} busy={saving}>
      <form className="field-stack" onSubmit={save} aria-busy={saving}>
        <label className="field">ชื่อเอกสาร
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={maxDocumentTitleLength} required disabled={saving} />
        </label>
        <label className="field">หมวดหมู่
          <CategorySelect value={category} onChange={setCategory} disabled={saving} />
        </label>
        <label className="field">หมายเหตุ
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={maxDocumentNoteLength} rows={4} disabled={saving} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>ยกเลิก</Button>
          <Button type="submit" disabled={saving}>{saving ? "กำลังบันทึก…" : "บันทึก"}</Button>
        </div>
      </form>
    </Modal>
  )
}
