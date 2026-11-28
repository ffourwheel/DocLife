import { readArchiveAccess } from "../../../lib/access"
import { listMemberships } from "../../../lib/members"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const access = await readArchiveAccess(request.headers)
  if (access.status === "signed-out") return Response.json({ error: "Unauthorized" }, { status: 401 })
  if (access.status !== "allowed" || access.role !== "admin") {
    return Response.json({ error: "Forbidden" }, { status: 403 })
  }
  return Response.json({ members: await listMemberships() }, {
    headers: { "Cache-Control": "private, no-store" },
  })
}
