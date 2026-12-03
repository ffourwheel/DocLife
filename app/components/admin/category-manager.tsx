"use client"

import { Folder, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { uncategorizedCategoryId, type ArchiveCategory } from "../../documents"
import { useArchive } from "../archive-provider"
import { CategoryForm } from "../category-form"
import { Button, ConfirmDialog, PageHeading, RowMenu } from "../ui"
import { AdminTable } from "./admin-table"

export function CategoryManager() {
  const { categories, setCategories, documents, setDocuments } = useArchive()
  const [form, setForm] = useState<ArchiveCategory | "add">()
  const [removing, setRemoving] = useState<ArchiveCategory>()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState("")
  const counts = new Map<string, number>()
  for (const entry of documents) counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1)

  async function remove(entry: ArchiveCategory) {
    if (deleting) return
    setDeleting(true)
    setError("")
    try {
      const response = await fetch("/api/admin/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id }),
      })
      if (!response.ok) {
        const result = await response.json()
        setError(result.error ?? "ลบหมวดหมู่ไม่สำเร็จ กรุณาลองอีกครั้ง")
        return
      }
      setCategories((current) => current.filter((item) => item.id !== entry.id))
      setDocuments((current) => current.map((item) => item.category === entry.id
        ? { ...item, category: uncategorizedCategoryId } : item))
      setRemoving(undefined)
    } catch {
      setError("ลบหมวดหมู่ไม่สำเร็จ กรุณาลองอีกครั้ง")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="category-management">
      <PageHeading title="จัดการหมวดหมู่"><Button onClick={() => setForm("add")}><Plus size={22} />เพิ่มหมวดหมู่</Button></PageHeading>
      <AdminTable columns={["หมวดหมู่", "จำนวนเอกสาร", "การจัดการ"]} empty={categories.length === 0}>
        {categories.map((entry) => <tr key={entry.id}>
          <td><div className="category-label"><Folder className="category-folder" data-category={entry.id} size={28} aria-hidden="true" /><strong>{entry.label}</strong></div></td>
          <td>{counts.get(entry.id) ?? 0}</td>
          <td className="action-cell">{entry.id !== uncategorizedCategoryId && <RowMenu label={`จัดการ ${entry.label}`}>
            <button type="button" onClick={() => setForm(entry)}><Pencil size={17} />เปลี่ยนชื่อ</button>
            <button type="button" className="danger-text" onClick={() => { setError(""); setRemoving(entry) }}><Trash2 size={17} />ลบหมวดหมู่</button>
          </RowMenu>}</td>
        </tr>)}
      </AdminTable>
      {form && <CategoryForm entry={form === "add" ? undefined : form} onClose={() => setForm(undefined)} />}
      {removing && <ConfirmDialog title="ลบหมวดหมู่" action={deleting ? "กำลังลบ…" : "ลบหมวดหมู่"}
        onClose={() => setRemoving(undefined)} onConfirm={() => remove(removing)} busy={deleting} error={error}>
        เอกสาร {counts.get(removing.id) ?? 0} รายการใน “{removing.label}” จะย้ายไป “ยังไม่จัดหมวด”
      </ConfirmDialog>}
    </section>
  )
}
