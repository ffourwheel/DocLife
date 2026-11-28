"use client"

import { ArrowLeftRight, Plus, UserCheck, UserMinus } from "lucide-react"
import { useState } from "react"
import { useArchive, type Member } from "../archive-provider"
import { Badge, Button, Modal, PageHeading, RowMenu, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

const memberStatuses = {
  active: { label: "ใช้งานอยู่", tone: "success" },
  pending: { label: "รอเข้าสู่ระบบ", tone: "warning" },
  revoked: { label: "ถอนสิทธิ์", tone: "danger" },
} as const

type MemberAction = { kind: "add" } | { kind: "role" | "access"; member: Member }

function MemberDialog({ action, onClose }: { action: MemberAction; onClose: () => void }) {
  const { members, setMembers } = useArchive()
  const member = action.kind === "add" ? undefined : action.member
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Member["role"]>(member?.role ?? "Member")
  const [error, setError] = useState("")
  const accessLabel = member?.status === "revoked" ? "คืนสิทธิ์" : "ถอนสิทธิ์"
  const title = action.kind === "add" ? "เพิ่มสมาชิก" : action.kind === "role" ? "เปลี่ยนบทบาท" : accessLabel

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action.kind === "add") {
      const address = email.trim().toLowerCase()
      if (members.some((item) => item.email === address)) { setError("อีเมลนี้อยู่ในรายชื่อสมาชิกแล้ว"); return }
      setMembers((current) => [...current, { email: address, name: "", role, status: "pending" }])
    } else {
      const currentMember = action.member
      const nextMember: Member = action.kind === "role"
        ? { ...currentMember, role }
        : { ...currentMember, status: currentMember.status === "revoked" ? "pending" : "revoked" }
      const updated = members.map((item) => item.email === currentMember.email ? nextMember : item)
      if (!updated.some((item) => item.role === "Admin" && item.status === "active")) {
        setError("คลังต้องมีผู้ดูแลที่ใช้งานอยู่อย่างน้อยหนึ่งคน")
        return
      }
      setMembers(updated)
    }
    onClose()
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="field-stack" onSubmit={save}>
        {action.kind === "add" && <label className="field">อีเมล Google<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
        {member && <p className="muted">{member.name || member.email}</p>}
        {action.kind !== "access" && <label className="field">บทบาท<Select value={role} onChange={(event) => setRole(event.target.value as Member["role"])}>
          <option value="Member">Member</option><option value="Admin">Admin</option>
        </Select></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button type="submit" variant={action.kind === "access" && member?.status !== "revoked" ? "danger" : "primary"}>{action.kind === "role" ? "บันทึก" : title}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function MemberManager() {
  const { members } = useArchive()
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("")
  const [status, setStatus] = useState("")
  const [action, setAction] = useState<MemberAction>()
  const results = members.filter((member) => (!role || member.role === role) && (!status || member.status === status)
    && `${member.name} ${member.email}`.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <PageHeading title="จัดการสมาชิก"><Button onClick={() => setAction({ kind: "add" })}><Plus size={22} />เพิ่มสมาชิก</Button></PageHeading>
      <div className="admin-filters">
        <SearchInput value={query} onChange={setQuery} placeholder="ค้นหาอีเมล" />
        <Select label="บทบาท" value={role} onChange={(event) => setRole(event.target.value)}><option value="">ทุกบทบาท</option><option>Admin</option><option>Member</option></Select>
        <Select label="สถานะสมาชิก" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">ทุกสถานะ</option>
          {Object.entries(memberStatuses).map(([value, item]) => <option value={value} key={value}>{item.label}</option>)}
        </Select>
      </div>
      <AdminTable columns={["ชื่อ / อีเมล", "บทบาท", "สถานะ", "การจัดการ"]} empty={results.length === 0}>
        {results.map((member, index) => <tr key={member.email}>
          <td><div className="member-identity"><span className="avatar" data-variant={index % 4}>{(member.name || member.email).slice(0, 1).toUpperCase()}</span>
            <span><strong>{member.name || member.email}</strong>{member.name && <small>{member.email}</small>}</span>
          </div></td>
          <td><Badge tone={member.role === "Admin" ? "teal" : "neutral"}>{member.role}</Badge></td>
          <td><Badge tone={memberStatuses[member.status].tone}>{memberStatuses[member.status].label}</Badge></td>
          <td className="action-cell"><RowMenu label={`จัดการ ${member.name || member.email}`}>
            <button type="button" onClick={() => setAction({ kind: "role", member })}><ArrowLeftRight size={17} />เปลี่ยนบทบาท</button>
            <button type="button" onClick={() => setAction({ kind: "access", member })}>{member.status === "revoked" ? <><UserCheck size={17} />คืนสิทธิ์</> : <><UserMinus size={17} />ถอนสิทธิ์</>}</button>
          </RowMenu></td>
        </tr>)}
      </AdminTable>
      {action && <MemberDialog action={action} onClose={() => setAction(undefined)} />}
    </>
  )
}
