"use client"

import { Folder, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import type { ArchiveCategory } from "../../documents"
import { useArchive } from "../archive-provider"
import { Button, ConfirmDialog, Modal, PageHeading, RowMenu } from "../ui"
import { AdminTable } from "./admin-table"

function CategoryForm({ entry, onClose }: { entry?: ArchiveCategory; onClose: () => void }) {
  const { categories, setCategories } = useArchive()
  const [name, setName] = useState(entry?.label ?? "")
  const [error, setError] = useState("")

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const label = name.trim().normalize("NFC")
    if (!label) { setError("กรอกชื่อหมวดหมู่"); return }
    if (categories.some((item) => item.id !== entry?.id && item.label.toLowerCase() === label.toLowerCase())) {
      setError("ชื่อนี้ถูกใช้แล้ว")
      return
    }
    if (entry) {
      setCategories((current) => current.map((item) => item.id === entry.id ? { ...item, label } : item))
    } else {
      const id = crypto.randomUUID()
      setCategories((current) => {
        const systemCategory = current.find((item) => item.id === "uncategorized")!
        return [...current.filter((item) => item.id !== systemCategory.id), { id, label }, systemCategory]
      })
    }
    onClose()
  }

  return <Modal title={entry ? "เปลี่ยนชื่อหมวดหมู่" : "เพิ่มหมวดหมู่"} onClose={onClose}>
    <form className="field-stack" onSubmit={save}>
      <label className="field">ชื่อหมวดหมู่<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>ยกเลิก</Button><Button type="submit">บันทึก</Button></div>
    </form>
  </Modal>
}

export function CategoryManager() {
  const { categories, setCategories, documents, setDocuments } = useArchive()
  const [form, setForm] = useState<ArchiveCategory | "add">()
  const [removing, setRemoving] = useState<ArchiveCategory>()
  const counts = new Map<string, number>()
  for (const entry of documents) counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1)

  function remove(entry: ArchiveCategory) {
    setCategories((current) => current.filter((item) => item.id !== entry.id))
    setDocuments((current) => current.map((item) => item.category === entry.id ? { ...item, category: "uncategorized" } : item))
    setRemoving(undefined)
  }

  return (
    <>
      <PageHeading title="จัดการหมวดหมู่"><Button onClick={() => setForm("add")}><Plus size={22} />เพิ่มหมวดหมู่</Button></PageHeading>
      <AdminTable columns={["หมวดหมู่", "จำนวนเอกสาร", "การจัดการ"]} empty={categories.length === 0}>
        {categories.map((entry) => <tr key={entry.id}>
          <td><div className="category-label"><Folder className="category-folder" data-category={entry.id} size={28} aria-hidden="true" /><strong>{entry.label}</strong></div></td>
          <td>{counts.get(entry.id) ?? 0}</td>
          <td className="action-cell">{entry.id !== "uncategorized" && <RowMenu label={`จัดการ ${entry.label}`}>
            <button type="button" onClick={() => setForm(entry)}><Pencil size={17} />เปลี่ยนชื่อ</button>
            <button type="button" className="danger-text" onClick={() => setRemoving(entry)}><Trash2 size={17} />ลบหมวดหมู่</button>
          </RowMenu>}</td>
        </tr>)}
      </AdminTable>
      {form && <CategoryForm entry={form === "add" ? undefined : form} onClose={() => setForm(undefined)} />}
      {removing && <ConfirmDialog title="ลบหมวดหมู่" action="ลบหมวดหมู่" onClose={() => setRemoving(undefined)} onConfirm={() => remove(removing)}>
        เอกสาร {counts.get(removing.id) ?? 0} รายการใน “{removing.label}” จะย้ายไป “ยังไม่จัดหมวด”
      </ConfirmDialog>}
    </>
  )
}
