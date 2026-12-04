"use client"

import { CarFront, CircleDollarSign, FileText, HeartPulse, House, Tag } from "lucide-react"
import { useArchive } from "./archive-provider"
import { Badge, Select } from "./ui"
import { indexStatusLabel, type Document, type FileType } from "../documents"

const categoryIcons = { home: House, car: CarFront, finance: CircleDollarSign, health: HeartPulse, uncategorized: FileText }

export function CategoryBadge({ category }: { category: string }) {
  const { categoryName } = useArchive()
  const Icon = categoryIcons[category as keyof typeof categoryIcons] ?? Tag
  return <Badge tone="teal"><Icon size={17} aria-hidden="true" />{categoryName(category)}</Badge>
}

export function CategorySelect({ value, onChange, all = false, disabled }: {
  value: string
  onChange: (value: string) => void
  all?: boolean
  disabled?: boolean
}) {
  const { categories } = useArchive()
  return <Select label="หมวดหมู่" value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
    {all && <option value="">ทุกหมวดหมู่</option>}
    {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
  </Select>
}

export function FileTypeSelect({ value, onChange }: { value: string; onChange: (type: FileType | "") => void }) {
  return <Select label="ชนิดไฟล์" value={value} onChange={(event) => onChange(event.target.value as FileType | "")}>
    <option value="">ชนิดไฟล์</option><option value="PDF">PDF</option><option value="DOCX">DOCX</option>
  </Select>
}

export function IndexStatus({ entry }: { entry: Document }) {
  const tones = { pending: "info", indexed: "success", partial: "warning", "name-only": "info", failed: "danger" } as const
  return <Badge tone={tones[entry.indexStatus]}>{indexStatusLabel[entry.indexStatus]}</Badge>
}

export function fileSize(bytes?: number) {
  if (bytes === undefined) return "—"
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}
