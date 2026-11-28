import { getDatabase } from "./auth"
import type { ArchiveRole } from "./access"

export type Membership = {
  email: string
  name: string | null
  role: ArchiveRole
  status: "active" | "pending" | "revoked"
}

export async function listMemberships() {
  const { rows } = await getDatabase().query<Membership>(
    `SELECT memberships.email, "user".name, memberships.role, memberships.status
     FROM memberships LEFT JOIN "user" ON "user".id = memberships.user_id
     ORDER BY memberships.email`,
  )
  return rows
}
