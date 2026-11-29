"use client"

import { ArrowLeftRight, Plus, UserCheck, UserX } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent } from "react"
import type { Membership } from "../../lib/members"
import { Badge, Button, Modal, PageHeading, RowMenu, SearchInput, Select } from "../ui"
import { AdminTable } from "./admin-table"

const memberStatuses = {
  active: { label: "ใช้งานอยู่", tone: "success" },
  pending: { label: "รอเข้าสู่ระบบ", tone: "warning" },
  revoked: { label: "ถอนสิทธิ์", tone: "danger" },
} as const

type MemberAction = { kind: "add" } | { kind: "role" | "revoke" | "restore"; member: Membership }

const actions = {
  add: { title: "เพิ่มสมาชิก", submit: "เพิ่มสมาชิก", success: "เพิ่มสมาชิกแล้ว" },
  role: { title: "เปลี่ยนบทบาท", submit: "บันทึกบทบาท", success: "เปลี่ยนบทบาทแล้ว" },
  revoke: { title: "ถอนสิทธิ์", submit: "ถอนสิทธิ์", success: "ถอนสิทธิ์แล้ว" },
  restore: { title: "คืนสิทธิ์", submit: "คืนสิทธิ์", success: "คืนสิทธิ์แล้ว" },
} as const

function MemberActionDialog({ action, onClose, onSaved }: {
  action: MemberAction
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { kind } = action
  const copy = actions[kind]
  const target = kind === "add" ? undefined : action.member
  const [email, setEmail] = useState(target?.email ?? "")
  const [role, setRole] = useState(target?.role ?? "member")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const requestInFlight = useRef(false)

  function close() {
    if (!requestInFlight.current) onClose()
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (requestInFlight.current) return
    requestInFlight.current = true
    setSaving(true)
    setError("")
    try {
      const response = await fetch("/api/admin/members", {
        method: kind === "add" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, action: kind, role }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(typeof body?.error === "string" ? body.error : "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง")
        return
      }
      onSaved(copy.success)
    } catch {
      setError("เชื่อมต่อระบบไม่ได้ กรุณาลองอีกครั้ง")
    } finally {
      requestInFlight.current = false
      setSaving(false)
    }
  }

  return <Modal title={copy.title} onClose={close}>
    <form className="field-stack" onSubmit={save} aria-busy={saving}>
      {kind === "add" ? (
        <label className="field">อีเมล Google
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required disabled={saving} />
          <small>สมาชิกจะได้รับสิทธิ์เมื่อเข้าสู่ระบบด้วยอีเมลนี้</small>
        </label>
      ) : <p className="member-action-target">{target?.email}</p>}
      {(kind === "add" || kind === "role") && (
        <label className="field">บทบาท
          <Select value={role} onChange={(event) => setRole(event.target.value === "admin" ? "admin" : "member")} disabled={saving}>
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </Select>
        </label>
      )}
      {kind === "revoke" && <p className="muted">สมาชิกจะเข้าคลังไม่ได้ตั้งแต่คำขอถัดไป เอกสารที่เคยเพิ่มจะอยู่ในคลัง</p>}
      {kind === "restore" && <p className="muted">บัญชีนี้จะกลับเข้าคลังได้ตามบทบาท {target?.role === "admin" ? "Admin" : "Member"}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button variant="secondary" disabled={saving} onClick={close}>ยกเลิก</Button>
        <Button type="submit" variant={kind === "revoke" ? "danger" : "primary"} disabled={saving || (kind === "role" && role === target?.role)}>
          {saving ? "กำลังบันทึก" : copy.submit}
        </Button>
      </div>
    </form>
  </Modal>
}

export function MemberManager({ members }: { members: Membership[] }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("")
  const [status, setStatus] = useState("")
  const [action, setAction] = useState<MemberAction>()
  const [message, setMessage] = useState("")
  const search = query.trim().toLowerCase()
  const results = members.filter((member) => (!role || member.role === role) && (!status || member.status === status)
    && member.email.includes(search))

  function openAction(nextAction: MemberAction) {
    setMessage("")
    setAction(nextAction)
  }

  function saved(success: string) {
    setAction(undefined)
    setMessage(success)
    router.refresh()
  }

  return (
    <section className="member-management">
      <PageHeading title="จัดการสมาชิก">
        <Button onClick={() => openAction({ kind: "add" })}><Plus size={22} aria-hidden="true" />เพิ่มสมาชิก</Button>
      </PageHeading>
      <div className="admin-filters member-filters">
        <SearchInput value={query} onChange={setQuery} placeholder="ค้นหาอีเมล" />
        <div className="member-filter">
          <span aria-hidden="true">บทบาท</span>
          <Select label="บทบาท" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">ทั้งหมด</option><option value="admin">Admin</option><option value="member">Member</option>
          </Select>
        </div>
        <div className="member-filter">
          <span aria-hidden="true">สถานะ</span>
          <Select label="สถานะสมาชิก" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">ทั้งหมด</option>
            {Object.entries(memberStatuses).map(([value, item]) => <option value={value} key={value}>{item.label}</option>)}
          </Select>
        </div>
      </div>
      {message && <p className="member-feedback" role="status">{message}</p>}
      <AdminTable columns={["ชื่อ / อีเมล", "บทบาท", "สถานะ", "การจัดการ"]} empty={results.length === 0}>
        {results.map((member, index) => <tr key={member.email}>
          <td><div className="member-identity"><span className="avatar" data-variant={index % 4} aria-hidden="true">{Array.from(member.name || member.email)[0]?.toUpperCase()}</span>
            <span><strong>{member.name || member.email}</strong>{member.name && <small>{member.email}</small>}</span>
          </div></td>
          <td><Badge tone={member.role === "admin" ? "teal" : "neutral"}>{member.role === "admin" ? "Admin" : "Member"}</Badge></td>
          <td><Badge tone={memberStatuses[member.status].tone}>{memberStatuses[member.status].label}</Badge></td>
          <td className="action-cell">
            <RowMenu label={`จัดการ ${member.email}`}>
              <button type="button" onClick={() => openAction({ kind: "role", member })}><ArrowLeftRight size={17} aria-hidden="true" />เปลี่ยนบทบาท</button>
              {member.status === "revoked" ? (
                <button type="button" onClick={() => openAction({ kind: "restore", member })}><UserCheck size={17} aria-hidden="true" />คืนสิทธิ์</button>
              ) : (
                <button type="button" className="danger-text" onClick={() => openAction({ kind: "revoke", member })}><UserX size={17} aria-hidden="true" />ถอนสิทธิ์</button>
              )}
            </RowMenu>
          </td>
        </tr>)}
      </AdminTable>
      {action && <MemberActionDialog action={action} onClose={() => setAction(undefined)} onSaved={saved} />}
    </section>
  )
}
