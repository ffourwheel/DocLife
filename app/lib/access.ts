import { getSessionCookie } from "better-auth/cookies"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import { getAuth, getDatabase } from "./auth"

export type ArchiveRole = "admin" | "member"
export type ArchiveUser = { id: string; name: string; email: string }
type ArchiveAccess =
  | { status: "signed-out" }
  | { status: "denied"; email: string }
  | { status: "allowed"; user: ArchiveUser; role: ArchiveRole }

export async function readArchiveAccess(requestHeaders: Headers): Promise<ArchiveAccess> {
  if (!getSessionCookie(requestHeaders)) return { status: "signed-out" }

  const session = await getAuth().api.getSession({ headers: requestHeaders })
  if (!session) return { status: "signed-out" }

  const { id, email, name, emailVerified } = session.user
  if (emailVerified !== true) return { status: "denied", email }

  const database = getDatabase()
  const current = await database.query<{ role: ArchiveRole; status: string }>(
    "SELECT role, status FROM memberships WHERE user_id = $1",
    [id],
  )
  const membership = current.rows[0]
  if (membership) {
    return membership.status === "active"
      ? { status: "allowed", user: { id, email, name }, role: membership.role }
      : { status: "denied", email }
  }

  // Only a verified user who owns the invited email can claim its pending membership.
  // A concurrent request for this same user can reuse the binding once it is active.
  const pending = await database.query<{ role: ArchiveRole }>(
    `UPDATE memberships SET user_id = $1, status = 'active'
     WHERE email = $2 AND (
       (user_id IS NULL AND status = 'pending') OR (user_id = $1 AND status = 'active')
     ) RETURNING role`,
    [id, email.trim().toLowerCase()],
  )
  const role = pending.rows[0]?.role
  return role ? { status: "allowed", user: { id, name, email }, role } : { status: "denied", email }
}

export const getPageAccess = cache(async () => readArchiveAccess(await headers()))

export async function requireArchivePage(role?: ArchiveRole) {
  const access = await getPageAccess()
  if (access.status === "signed-out") redirect("/login")
  if (access.status === "denied") redirect("/access-denied")
  if (role && role !== access.role) redirect("/")
  return access
}
