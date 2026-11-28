"use client"

import { Pencil, Trash2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { formatDate, matchesQuery, type Document, type FileType } from "../../documents"
import { useArchive } from "../archive-provider"
import { CategorySelect, FileTypeSelect, IndexStatus } from "../document-controls"
import { DocumentForm } from "../document-form"
import { ConfirmDialog, FileIcon, PageHeading, RowMenu, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

export function DocumentManager() {
  const { documents, setDocuments, categoryName } = useArchive()
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("")
  const [type, setType] = useState<FileType | "">("")
  const [status, setStatus] = useState("")
  const [editing, setEditing] = useState<Document>()
  const [removing, setRemoving] = useState<Document>()
  const results = documents.filter((entry) => (!category || entry.category === category) && (!type || entry.type === type)
    && (!status || status === (entry.excerpt ? "indexed" : "name-only")) && matchesQuery(entry, query))

  function remove(entry: Document) {
    setDocuments((current) => current.filter((item) => item.id !== entry.id))
    if (entry.fileUrl) URL.revokeObjectURL(entry.fileUrl)
    setRemoving(undefined)
  }

  return (
    <>
      <PageHeading title="จัดการเอกสาร" />
      <div className="admin-filters">
        <SearchInput value={query} onChange={setQuery} placeholder="ค้นหาชื่อเอกสาร" />
        <CategorySelect value={category} onChange={setCategory} all />
        <FileTypeSelect value={type} onChange={setType} />
        <Select label="สถานะเอกสาร" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">ทุกสถานะ</option><option value="indexed">ค้นเนื้อหาได้</option><option value="name-only">ค้นได้เฉพาะชื่อ</option>
        </Select>
      </div>
      <AdminTable columns={["ชื่อเอกสาร", "หมวดหมู่", "ผู้เพิ่ม", "วันครบกำหนด", "สถานะ", "การจัดการ"]} empty={results.length === 0}>
        {results.map((entry) => <tr key={entry.id}>
          <td><Link className="file-label" href={`/documents/${entry.id}`}><FileIcon type={entry.type} /><strong>{entry.filename}</strong></Link></td>
          <td>{categoryName(entry.category)}</td><td>{entry.uploadedBy ?? "—"}</td><td className="nowrap">{entry.dueOn ? formatDate(entry.dueOn) : "—"}</td><td><IndexStatus entry={entry} /></td>
          <td className="action-cell"><RowMenu label={`จัดการ ${entry.title}`}>
            <button type="button" onClick={() => setEditing(entry)}><Pencil size={17} />แก้ไขข้อมูล</button>
            <button type="button" className="danger-text" onClick={() => setRemoving(entry)}><Trash2 size={17} />ลบเอกสาร</button>
          </RowMenu></td>
        </tr>)}
      </AdminTable>
      {editing && <DocumentForm entry={editing} onClose={() => setEditing(undefined)} />}
      {removing && <ConfirmDialog title="ลบเอกสาร" action="ลบเอกสาร" onClose={() => setRemoving(undefined)} onConfirm={() => remove(removing)}>ต้องการลบ “{removing.title}” ออกจากคลังหรือไม่</ConfirmDialog>}
    </>
  )
}
