"use client"

import Link from "next/link"
import { useState } from "react"
import { formatDate, matchesQuery, type FileType } from "../../documents"
import { useArchive } from "../archive-provider"
import { CategorySelect, FileTypeSelect, IndexStatus } from "../document-controls"
import { FileIcon, PageHeading, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

export function DocumentManager() {
  const { documents, categoryName } = useArchive()
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("")
  const [type, setType] = useState<FileType | "">("")
  const [status, setStatus] = useState("")
  const results = documents.filter((entry) => (!category || entry.category === category) && (!type || entry.type === type)
    && (!status || status === (entry.excerpt ? "indexed" : "name-only")) && matchesQuery(entry, query))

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
      <AdminTable columns={["ชื่อเอกสาร", "หมวดหมู่", "ผู้เพิ่ม", "วันครบกำหนด", "สถานะ"]} empty={results.length === 0}>
        {results.map((entry) => <tr key={entry.id}>
          <td><Link className="file-label" href={`/documents/${entry.id}`}><FileIcon type={entry.type} /><strong>{entry.filename}</strong></Link></td>
          <td>{categoryName(entry.category)}</td><td>{entry.uploadedBy ?? "—"}</td><td className="nowrap">{entry.dueOn ? formatDate(entry.dueOn) : "—"}</td><td><IndexStatus entry={entry} /></td>
        </tr>)}
      </AdminTable>
    </>
  )
}
