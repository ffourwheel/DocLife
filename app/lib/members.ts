import { getDatabase } from "./auth"
import type { ArchiveRole } from "./access"

export type Membership = {
  email: string
  name: string | null
  role: ArchiveRole
  status: "active" | "pending" | "revoked"
}

type MembershipChange = { email: string } & (
  | { action: "add" | "role"; role: ArchiveRole }
  | { action: "revoke" | "restore" }
)

export function parseMembershipChange(input: unknown, method: "POST" | "PATCH"): MembershipChange | undefined {
  if (!input || typeof input !== "object" || !("email" in input) || typeof input.email !== "string") return
  const email = input.email.trim().toLowerCase()
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) return

  const role = "role" in input ? input.role : undefined
  if (method === "POST") {
    if (role === "admin" || role === "member") return { action: "add", email, role }
    return
  }

  const action = "action" in input ? input.action : undefined
  if (action === "revoke" || action === "restore") return { action, email }
  if (action === "role" && (role === "admin" || role === "member")) return { action, email, role }
}

export async function listMemberships() {
  const { rows } = await getDatabase().query<Membership>(
    `SELECT memberships.email, "user".name, memberships.role, memberships.status
     FROM memberships LEFT JOIN "user" ON "user".id = memberships.user_id
     ORDER BY memberships.email`,
  )
  return rows
}

export async function changeMembership(adminId: string, change: MembershipChange) {
  const connection = await getDatabase().connect()
  let committed = false
  try {
    await connection.query("BEGIN ISOLATION LEVEL READ COMMITTED")
    // Serialize membership writes, including the UPDATE that binds an invited user at sign-in.
    await connection.query("LOCK TABLE memberships IN SHARE ROW EXCLUSIVE MODE")

    const admin = await connection.query(
      "SELECT 1 FROM memberships WHERE user_id = $1 AND role = 'admin' AND status = 'active'",
      [adminId],
    )
    if (!admin.rowCount) return "forbidden"

    const { email, action } = change
    if (action === "add") {
      const added = await connection.query(
        "INSERT INTO memberships (email, role) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING",
        [email, change.role],
      )
      if (!added.rowCount) return "duplicate"
    } else {
      const { rows: [member] } = await connection.query<Pick<Membership, "role" | "status"> & { user_id: string | null }>(
        "SELECT role, status, user_id FROM memberships WHERE email = $1",
        [email],
      )
      if (!member) return "not-found"

      const role = action === "role" ? change.role : member.role
      let status = member.status
      if (action === "revoke") status = "revoked"
      if (action === "restore" && status === "revoked") status = member.user_id ? "active" : "pending"

      if (member.role === "admin" && member.status === "active" && (role !== "admin" || status !== "active")) {
        const remaining = await connection.query(
          "SELECT 1 FROM memberships WHERE email <> $1 AND role = 'admin' AND status = 'active' LIMIT 1",
          [email],
        )
        if (!remaining.rowCount) return "last-admin"
      }

      await connection.query("UPDATE memberships SET role = $2, status = $3 WHERE email = $1", [email, role, status])
    }

    await connection.query("COMMIT")
    committed = true
    return "ok"
  } finally {
    try {
      if (!committed) await connection.query("ROLLBACK")
      connection.release()
    } catch {
      connection.release(true)
    }
  }
}
