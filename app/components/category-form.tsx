"use client"

import { useState } from "react"
import { maxCategoryNameLength, uncategorizedCategoryId, type ArchiveCategory } from "../documents"
import { useArchive } from "./archive-provider"
import { Button, Modal } from "./ui"

export function CategoryForm({ entry, onClose, onSaved }: {
  entry?: ArchiveCategory
  onClose: () => void
  onSaved?: (category: ArchiveCategory) => void
}) {
  const { setCategories } = useArchive()
  const [name, setName] = useState(entry?.label ?? "")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const label = name.trim()
    if (!label) { setError("กรอกชื่อหมวดหมู่"); return }

    setSaving(true)
    setError("")
    try {
      const response = await fetch("/api/admin/categories", {
        method: entry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry?.id, label }),
      })
      const result = await response.json()
      if (!response.ok || !result.category) {
        setError(result.error ?? "บันทึกหมวดหมู่ไม่สำเร็จ กรุณาลองอีกครั้ง")
        return
      }

      const category: ArchiveCategory = result.category
      setCategories((current) => entry
        ? current.map((item) => item.id === category.id ? category : item)
        : [...current.filter((item) => item.id !== uncategorizedCategoryId),
          category, ...current.filter((item) => item.id === uncategorizedCategoryId)])
      onSaved?.(category)
      onClose()
    } catch {
      setError("บันทึกหมวดหมู่ไม่สำเร็จ กรุณาลองอีกครั้ง")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={entry ? "เปลี่ยนชื่อหมวดหมู่" : "เพิ่มหมวดหมู่"} onClose={onClose} busy={saving}>
      <form className="field-stack" onSubmit={save} aria-busy={saving}>
        <label className="field">ชื่อหมวดหมู่
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={maxCategoryNameLength} disabled={saving} />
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
