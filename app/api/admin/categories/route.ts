import { maxCategoryNameLength, uncategorizedCategoryId } from "../../../documents"
import { readArchiveAccess } from "../../../lib/access"
import { createArchiveCategory, removeArchiveCategory, renameArchiveCategory } from "../../../lib/archive-categories"

export const runtime = "nodejs"

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
}

async function mutate(request: Request, method: "POST" | "PATCH" | "DELETE") {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
    if (access.status !== "allowed" || access.role !== "admin") {
      return reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการหมวดหมู่" }, 403)
    }
    if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin) {
      return reply({ error: "ต้องจัดการหมวดหมู่จากหน้าเว็บ DocLife" }, 403)
    }
    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
      return reply({ error: "คำขอต้องอยู่ในรูปแบบ JSON" }, 415)
    }

    const input: unknown = await request.json().catch(() => null)
    if (!input || typeof input !== "object") return reply({ error: "ตรวจสอบข้อมูลหมวดหมู่" }, 400)
    const id = "id" in input && typeof input.id === "string" ? input.id : ""
    if (method !== "POST" && !/^[a-z0-9-]{1,64}$/.test(id)) {
      return reply({ error: "ไม่พบหมวดหมู่ที่ต้องการจัดการ" }, 404)
    }
    if (method !== "POST" && id === uncategorizedCategoryId) {
      return reply({ error: "หมวดหมู่ของระบบเปลี่ยนชื่อหรือลบไม่ได้" }, 422)
    }
    if (method === "DELETE") {
      const removed = await removeArchiveCategory(id)
      return removed ? reply({ id }) : reply({ error: "ไม่พบหมวดหมู่" }, 404)
    }

    const label = "label" in input && typeof input.label === "string" ? input.label.trim().normalize("NFC") : ""
    if (!label || label.length > maxCategoryNameLength || /[\x00-\x1f\x7f]/.test(label)) {
      return reply({ error: "กรอกชื่อหมวดหมู่ไม่เกิน 80 ตัวอักษร" }, 422)
    }
    const category = method === "POST" ? await createArchiveCategory(label) : await renameArchiveCategory(id, label)
    return category ? reply({ category }, method === "POST" ? 201 : 200) : reply({ error: "ไม่พบหมวดหมู่" }, 404)
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505" &&
        "constraint" in error && error.constraint === "archive_categories_label_unique") {
      return reply({ error: "ชื่อหมวดหมู่นี้ถูกใช้แล้ว" }, 409)
    }
    console.error("DocLife could not save a category change", error)
    return reply({ error: "จัดการหมวดหมู่ไม่สำเร็จ กรุณาลองอีกครั้ง" }, 503)
  }
}

export const POST = (request: Request) => mutate(request, "POST")
export const PATCH = (request: Request) => mutate(request, "PATCH")
export const DELETE = (request: Request) => mutate(request, "DELETE")
