"use client"

import { Pencil, Trash2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { formatDate, indexStatusLabel, matchesQuery, type Document, type FileType } from "../../documents"
import { useArchive } from "../archive-provider"
import { CategorySelect, FileTypeSelect, IndexStatus } from "../document-controls"
import { DocumentEditForm } from "../document-edit-form"
import { ConfirmDialog, FileIcon, PageHeading, RowMenu, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

const deleteError = "ลบเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง"

export function DocumentManager() {
  const { documents, setDocuments, categoryName } = useArchive()
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("")
  const [type, setType] = useState<FileType | "">("")
  const [status, setStatus] = useState("")
  const [editing, setEditing] = useState<Document>()
  const [removing, setRemoving] = useState<Document>()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState("")
  const results = documents.filter((entry) => (!category || entry.category === category) && (!type || entry.type === type)
    && (!status || status === entry.indexStatus) && matchesQuery(entry, query))

  async function remove(entry: Document) {
    if (deleting) return
    setDeleting(true)
    setError("")
    try {
      const response = await fetch(`/api/documents/${entry.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: entry.title }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        setError(result?.error ?? deleteError)
        return
      }
      setDocuments((current) => current.filter((item) => item.id !== entry.id))
      setRemoving(undefined)
    } catch {
      setError(deleteError)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="document-management">
      <PageHeading title="จัดการเอกสาร" />
      <div className="card document-management-card">
        <div className="admin-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="ค้นหาชื่อเอกสาร" />
          <CategorySelect value={category} onChange={setCategory} all />
          <FileTypeSelect value={type} onChange={setType} />
          <Select label="สถานะเอกสาร" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">ทุกสถานะ</option>
            {Object.entries(indexStatusLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </Select>
        </div>
        <AdminTable columns={["ชื่อเอกสาร", "หมวดหมู่", "ผู้เพิ่ม", "วันครบกำหนด", "สถานะ", "การจัดการ"]} empty={results.length === 0}>
          {results.map((entry) => <tr key={entry.id}>
            <td><Link className="file-label" href={`/documents/${entry.id}`}>
              <FileIcon type={entry.type} />
              <span className="admin-document-name"><strong>{entry.title}</strong>
                {entry.filename !== entry.title && <small className="muted">{entry.filename}</small>}
              </span>
            </Link></td>
            <td>{categoryName(entry.category)}</td>
            <td>{entry.uploadedBy ?? "—"}</td>
            <td className="nowrap">{entry.dueOn ? formatDate(entry.dueOn) : "—"}</td>
            <td><IndexStatus entry={entry} /></td>
            <td className="action-cell"><RowMenu label={`จัดการ ${entry.title}`}>
              <button type="button" onClick={() => setEditing(entry)}><Pencil size={17} aria-hidden="true" />แก้ไขข้อมูล</button>
              <button type="button" className="danger-text" onClick={() => { setError(""); setRemoving(entry) }}><Trash2 size={17} aria-hidden="true" />ลบเอกสาร</button>
            </RowMenu></td>
          </tr>)}
        </AdminTable>
      </div>
      {editing && <DocumentEditForm entry={editing} onClose={() => setEditing(undefined)} />}
      {removing && <ConfirmDialog title="ลบเอกสาร" action={deleting ? "กำลังลบ…" : "ยืนยันลบเอกสาร"}
        onClose={() => setRemoving(undefined)} onConfirm={() => remove(removing)} busy={deleting} error={error}>
        ต้องการลบเอกสาร <strong className="admin-document-name">“{removing.title}”</strong> ออกจากคลังถาวรหรือไม่
      </ConfirmDialog>}
    </section>
  )
}
