"use client"

import { useState } from "react"
import type { Membership } from "../../lib/members"
import { Badge, PageHeading, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

const memberStatuses = {
  active: { label: "ใช้งานอยู่", tone: "success" },
  pending: { label: "รอเข้าสู่ระบบ", tone: "warning" },
  revoked: { label: "ถอนสิทธิ์", tone: "danger" },
} as const

export function MemberManager({ members }: { members: Membership[] }) {
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("")
  const [status, setStatus] = useState("")
  const results = members.filter((member) => (!role || member.role === role) && (!status || member.status === status)
    && `${member.name ?? ""} ${member.email}`.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <PageHeading title="จัดการสมาชิก" />
      <div className="admin-filters">
        <SearchInput value={query} onChange={setQuery} placeholder="ค้นหาอีเมล" />
        <Select label="บทบาท" value={role} onChange={(event) => setRole(event.target.value)}><option value="">ทุกบทบาท</option><option value="admin">Admin</option><option value="member">Member</option></Select>
        <Select label="สถานะสมาชิก" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">ทุกสถานะ</option>
          {Object.entries(memberStatuses).map(([value, item]) => <option value={value} key={value}>{item.label}</option>)}
        </Select>
      </div>
      <AdminTable columns={["ชื่อ / อีเมล", "บทบาท", "สถานะ"]} empty={results.length === 0}>
        {results.map((member, index) => <tr key={member.email}>
          <td><div className="member-identity"><span className="avatar" data-variant={index % 4}>{(member.name || member.email).slice(0, 1).toUpperCase()}</span>
            <span><strong>{member.name || member.email}</strong>{member.name && <small>{member.email}</small>}</span>
          </div></td>
          <td><Badge tone={member.role === "admin" ? "teal" : "neutral"}>{member.role === "admin" ? "Admin" : "Member"}</Badge></td>
          <td><Badge tone={memberStatuses[member.status].tone}>{memberStatuses[member.status].label}</Badge></td>
        </tr>)}
      </AdminTable>
    </>
  )
}
