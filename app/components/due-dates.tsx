"use client"

import { CalendarCheck, CalendarClock, ChevronRight, CircleAlert, FileText } from "lucide-react"
import Link from "next/link"
import { deadlineLabel, documentDeadlines, formatDate } from "../documents"
import { useArchive } from "./archive-provider"
import { Badge, PageHeading } from "./ui"

const sections = [
  { group: "overdue", title: "เกินกำหนด", tone: "danger", icon: CircleAlert },
  { group: "today", title: "ครบวันนี้", tone: "warning", icon: CalendarClock },
  { group: "upcoming", title: "ใกล้ครบกำหนด", tone: "teal", icon: CalendarCheck },
] as const

export function DueDates() {
  const { documents, today, categoryName } = useArchive()
  const deadlines = documentDeadlines(documents, today)

  return (
    <>
      <PageHeading title="ครบกำหนด" />
      <div className="due-sections">
        {sections.map(({ group, title, tone, icon: Icon }) => {
          const entries = deadlines[group]
          return (
            <section className="card due-section" key={tone} aria-labelledby={`due-${tone}`}>
              <div className="due-section-heading" data-tone={tone}><Icon size={25} aria-hidden="true" /><h2 id={`due-${tone}`}>{title}</h2><Badge tone={tone}>{title}</Badge></div>
              {entries.length === 0 && <p className="due-empty muted">ไม่มีเอกสารในช่วงนี้</p>}
              {entries.map(({ entry, dueOn, days }) =>
                <Link className="due-row" href={`/documents/${entry.id}`} key={entry.id}>
                  <FileText size={25} className="muted" aria-hidden="true" />
                  <span className="due-title"><strong>{entry.title}</strong><small>หมวดหมู่: {categoryName(entry.category)}</small></span>
                  <span className="due-date"><small>วันที่ครบกำหนด</small><strong>{formatDate(dueOn)}</strong></span>
                  <Badge tone={tone}>{deadlineLabel(days)}</Badge>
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
