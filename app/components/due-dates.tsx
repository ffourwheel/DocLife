"use client"

import { CalendarCheck, CalendarClock, ChevronRight, CircleAlert, FileText } from "lucide-react"
import Link from "next/link"
import { daysUntil, formatDate } from "../documents"
import { useArchive } from "./archive-provider"
import { Badge, PageHeading } from "./ui"

const sections = [
  { title: "เกินกำหนด", tone: "danger", icon: CircleAlert, includes: (days: number) => days < 0 },
  { title: "ครบวันนี้", tone: "warning", icon: CalendarClock, includes: (days: number) => days === 0 },
  { title: "ใกล้ครบกำหนด", tone: "teal", icon: CalendarCheck, includes: (days: number) => days > 0 && days <= 30 },
]

export function DueDates() {
  const { documents, today, categoryName } = useArchive()
  const deadlines = documents.flatMap((entry) => entry.dueOn ? [{ entry, dueOn: entry.dueOn, days: daysUntil(entry.dueOn, today) }] : [])
    .sort((left, right) => left.days - right.days)

  return (
    <>
      <PageHeading title="ครบกำหนด" />
      <div className="due-sections">
        {sections.map(({ title, tone, icon: Icon, includes }) => {
          const entries = deadlines.filter(({ days }) => includes(days))
          return (
            <section className="card due-section" key={tone} aria-labelledby={`due-${tone}`}>
              <div className="due-section-heading" data-tone={tone}><Icon size={25} aria-hidden="true" /><h2 id={`due-${tone}`}>{title}</h2><Badge tone={tone}>{title}</Badge></div>
              {entries.length === 0 && <p className="due-empty muted">ไม่มีเอกสารในช่วงนี้</p>}
              {entries.map(({ entry, dueOn, days }) =>
                <Link className="due-row" href={`/documents/${entry.id}`} key={entry.id}>
                  <FileText size={25} className="muted" aria-hidden="true" />
                  <span className="due-title"><strong>{entry.title}</strong><small>หมวดหมู่: {categoryName(entry.category)}</small></span>
                  <span className="due-date"><small>วันที่ครบกำหนด</small><strong>{formatDate(dueOn)}</strong></span>
                  <Badge tone={tone}>{days === 0 ? title : days < 0 ? `เกิน ${-days} วัน` : `อีก ${days} วัน`}</Badge>
                  <ChevronRight size={19} className="due-arrow muted" aria-hidden="true" />
                </Link>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
