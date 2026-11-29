import { readArchiveAccess } from "../../../lib/access"
import { changeMembership, listMemberships, parseMembershipChange } from "../../../lib/members"

export const runtime = "nodejs"

const headers = { "Cache-Control": "private, no-store" }

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers })
}

async function readAdmin(request: Request) {
  const access = await readArchiveAccess(request.headers)
  if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
  if (access.status !== "allowed" || access.role !== "admin") {
    return reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการสมาชิก" }, 403)
  }
  return access.user
}

export async function GET(request: Request) {
  const admin = await readAdmin(request)
  if (admin instanceof Response) return admin
  return reply({ members: await listMemberships() })
}

async function mutate(request: Request, method: "POST" | "PATCH") {
  const admin = await readAdmin(request)
  if (admin instanceof Response) return admin

  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return reply({ error: "คำขอต้องอยู่ในรูปแบบ JSON" }, 415)
  }
  const change = parseMembershipChange(await request.json().catch(() => null), method)
  if (!change) return reply({ error: "ตรวจสอบอีเมล บทบาท และการจัดการที่เลือก" }, 400)

  const result = await changeMembership(admin.id, change)
  switch (result) {
    case "forbidden": return reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการสมาชิก" }, 403)
    case "duplicate": return reply({ error: "อีเมลนี้อยู่ในรายชื่อสมาชิกแล้ว" }, 409)
    case "not-found": return reply({ error: "ไม่พบสมาชิกที่ต้องการจัดการ" }, 404)
    case "last-admin": return reply({ error: "ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน" }, 409)
    case "ok": return reply({ ok: true }, method === "POST" ? 201 : 200)
  }
}

export async function POST(request: Request) {
  return mutate(request, "POST")
}

export async function PATCH(request: Request) {
  return mutate(request, "PATCH")
}
