"use client"

import { ChevronRight, ExternalLink, Eye, Folder, Plus } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { searchParamsFor, type SearchFilters } from "../document-search"
import { daysUntil, formatDate, maxSearchQueryLength, type Document, type DocumentSearchResult, type FileType } from "../documents"
import { useArchive } from "./archive-provider"
import { CategoryBadge, CategorySelect, FileTypeSelect, IndexStatus } from "./document-controls"
import { DocumentForm } from "./document-form"
import { SearchHighlight } from "./search-highlight"
import { Badge, Button, EmptyState, FileIcon, PageHeading, RowMenu, SearchInput } from "./ui"

function DocumentTable({ entries }: { entries: Document[] }) {
  return (
    <div className="card table-wrap">
      <table className="archive-table library-table">
        <thead><tr><th scope="col">ชื่อเอกสาร</th><th scope="col">หมวดหมู่</th><th scope="col">วันที่อัปโหลด</th><th scope="col"><span className="sr-only">จัดการ</span></th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <td>
            <Link href={`/documents/${entry.id}`} className="file-label">
              <FileIcon type={entry.type} /><span><strong>{entry.title}</strong><small>{entry.filename}</small></span>
            </Link>
            <div className="library-document-meta"><small>เพิ่มโดย {entry.uploadedBy ?? "—"}</small><IndexStatus entry={entry} /></div>
          </td>
          <td><CategoryBadge category={entry.category} /></td>
          <td className="nowrap">{formatDate(entry.addedOn)}</td>
          <td className="action-cell"><RowMenu label={`จัดการ ${entry.title}`}>
            <Link href={`/documents/${entry.id}`}><Eye size={17} />เปิดเอกสาร</Link>
          </RowMenu></td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}

function UpcomingPanel() {
  const { documents, today } = useArchive()
  const upcoming = documents.flatMap((entry) => {
    if (!entry.dueOn) return []
    const days = daysUntil(entry.dueOn, today)
    return days >= 0 && days <= 30 ? [{ entry, dueOn: entry.dueOn, days }] : []
  }).sort((left, right) => left.days - right.days).slice(0, 2)

  return (
    <aside className="card upcoming-panel">
      <h2>ใกล้ครบกำหนด</h2>
      {upcoming.length === 0 && <p className="muted">ไม่มีเอกสารใกล้ครบกำหนด</p>}
      {upcoming.map(({ entry, dueOn, days }) => <Link className="upcoming-row" key={entry.id} href={`/documents/${entry.id}`}>
        <FileIcon type={entry.type} /><span><strong>{entry.title}</strong><small>ครบกำหนด {formatDate(dueOn)}</small></span>
        <Badge tone="warning">{days === 0 ? "ครบวันนี้" : `เหลือ ${days} วัน`}</Badge>
      </Link>)}
      <Link className="text-link panel-link" href="/due">ดูทั้งหมด <ChevronRight size={19} /></Link>
    </aside>
  )
}

type SearchResponse = { entries?: DocumentSearchResult[]; semanticAvailable?: boolean; error?: string }

function SearchResults({ response, filters, onClear, onRetry }: {
  response?: SearchResponse; filters: SearchFilters; onClear: () => void; onRetry: () => void
}) {
  const { categoryName } = useArchive()
  return (
    <section className="result-section" aria-label="ผลการค้นหา">
      <h2>ผลการค้นหา</h2>
      {!response && <p className="muted" role="status">กำลังค้นหา…</p>}
      {response?.semanticAvailable === false && <p className="muted" role="status">การค้นตามความหมายยังไม่พร้อม ขณะนี้แสดงผลจากชื่อ เลขอ้างอิง และคำตรง</p>}
      {response?.error && <EmptyState>{response.error} <button type="button" className="text-link" onClick={onRetry}>ลองค้นหาอีกครั้ง</button></EmptyState>}
      {response?.entries?.length === 0 && <EmptyState>ไม่พบเอกสารสำหรับ “{filters.q}” <button type="button" className="text-link" onClick={onClear}>ล้างคำค้นและตัวกรอง</button></EmptyState>}
      {response?.entries?.map((entry) => {
        const params = searchParamsFor(filters)
        if (entry.location) params.set("position", String(entry.location.position))
        const href = `/documents/${entry.id}?${params}`
        const location = entry.location?.label
        return (
          <article className="card result-card" key={entry.id}>
            <FileIcon type={entry.type} />
            <div className="result-copy"><h3><Link href={href}>{entry.title}</Link></h3>
              <p className="muted">ชนิดไฟล์: {entry.type} <span className="separator">|</span> หมวดหมู่: {categoryName(entry.category)}</p>
              <p><SearchHighlight text={entry.matchText} query={filters.q} /></p>
              <small><Folder size={15} aria-hidden="true" /> {categoryName(entry.category)}{entry.location?.heading ? ` / ${entry.location.heading}` : ""}</small>
              {entry.indexStatus !== "indexed" && <IndexStatus entry={entry} />}
            </div>
            <div className="result-actions"><Badge>{entry.type}{location ? ` · ${location}` : ""}</Badge>
              <Link className="button button-secondary" href={href}><ExternalLink size={16} />{location ? `เปิด${location}` : "เปิดเอกสาร"}</Link>
            </div>
          </article>
        )
      })}
    </section>
  )
}

export function DocumentLibrary({ initialFilters }: { initialFilters: SearchFilters }) {
  const { categories, documents } = useArchive()
  const [query, setQuery] = useState(initialFilters.q)
  const [category, setCategory] = useState(initialFilters.category)
  const [fileType, setFileType] = useState<FileType | "">(initialFilters.type)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<(SearchResponse & { key: string })>()
  const term = query.trim()
  const searchFilters = { q: term, category, type: fileType }
  const params = searchParamsFor(searchFilters).toString()
  const key = `${attempt}:${params}`
  const entries = documents.filter((entry) =>
    (!category || entry.category === category) && (!fileType || entry.type === fileType))
  const filters = [{ id: "", label: "ทุกหมวดหมู่" }, ...categories]

  useEffect(() => {
    const url = params ? `/?${params}` : "/"
    if (window.location.pathname === "/" && window.location.pathname + window.location.search !== url) {
      window.history.replaceState(null, "", url)
    }
  }, [params])

  useEffect(() => {
    if (!term) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/documents/search?${params}`, { signal: controller.signal })
        if (response.status === 401 || response.status === 403) {
          window.location.assign(response.status === 401 ? "/login" : "/access-denied")
          return
        }
        const body = await response.json()
        if (!controller.signal.aborted) setResponse(response.ok
          ? { key, entries: body.results, semanticAvailable: body.semanticAvailable }
          : { key, error: body.error })
      } catch {
        if (!controller.signal.aborted) setResponse({ key, error: "ค้นหาเอกสารไม่สำเร็จ" })
      }
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [documents, key, params, term])

  function clearFilters() {
    setQuery("")
    setCategory("")
    setFileType("")
  }

  return (
    <>
      <PageHeading title="คลังเอกสาร"><Button onClick={() => setUploadOpen(true)}><Plus size={24} />อัปโหลดเอกสาร</Button></PageHeading>
      <div className={`library-controls ${term ? "is-searching" : ""}`}>
        <SearchInput value={query} onChange={setQuery} onSubmit={() => setAttempt(attempt + 1)} maxLength={maxSearchQueryLength} placeholder="ค้นหาชื่อ เลขอ้างอิง หรือความหมายของเอกสาร" />
        {term && <CategorySelect value={category} onChange={setCategory} all />}
        {!term && <div className="filter-chips" aria-label="กรองตามหมวดหมู่">{filters.map((entry) =>
          <button type="button" key={entry.id} className="filter-chip" aria-pressed={category === entry.id} onClick={() => setCategory(entry.id)}>{entry.label}</button>
        )}</div>}
        <FileTypeSelect value={fileType} onChange={setFileType} />
      </div>
      {term ? <SearchResults response={response?.key === key ? response : undefined} filters={searchFilters} onClear={clearFilters} onRetry={() => setAttempt(attempt + 1)} /> :
        <div className="library-columns">
          {entries.length > 0 ? <DocumentTable entries={entries} /> :
            <EmptyState>{documents.length === 0 ? "ยังไม่มีเอกสาร" : "ไม่มีเอกสารในตัวกรองนี้"} {documents.length > 0 && <button type="button" className="text-link" onClick={clearFilters}>ล้างตัวกรอง</button>}</EmptyState>}
          <UpcomingPanel />
        </div>}
      {uploadOpen && <DocumentForm onClose={() => setUploadOpen(false)} onUploaded={clearFilters} />}
    </>
  )
}
