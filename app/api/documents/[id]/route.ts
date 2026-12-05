import { after } from "next/server"
import { isArchiveCategoryId, isDocumentDueDate, isDocumentId, isDocumentTitle, maxDocumentNoteLength } from "../../../documents"
import { readArchiveAccess } from "../../../lib/access"
import { cleanDeletedDocument, deleteArchiveDocument, DocumentEditError, updateArchiveDocument } from "../../../lib/archive-documents"

export const runtime = "nodejs"

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
    if (access.status !== "allowed" || request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin) {
      return reply({ error: "บัญชีนี้ไม่มีสิทธิ์แก้ไขเอกสารจากหน้านี้" }, 403)
    }

    const { id } = await params
    if (!isDocumentId(id)) return reply({ error: "ไม่พบเอกสาร" }, 404)

    const body: unknown = await request.json().catch(() => null)
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply({ error: "ข้อมูลเอกสารไม่ถูกต้อง" }, 422)
    }

    const { title, category, note, dueOn } = body as Record<string, unknown>
    if (title === undefined && category === undefined && note === undefined && dueOn === undefined) {
      return reply({ error: "กรุณาระบุข้อมูลที่ต้องการแก้ไข" }, 422)
    }
    if (title !== undefined && (typeof title !== "string" || !isDocumentTitle(title.trim()))) {
      return reply({ error: "กรุณาตรวจสอบชื่อเอกสาร" }, 422)
    }
    if (category !== undefined && (typeof category !== "string" || !isArchiveCategoryId(category))) {
      return reply({ error: "กรุณาเลือกหมวดหมู่เอกสาร" }, 422)
    }
    if (note !== undefined && (typeof note !== "string" || note.length > maxDocumentNoteLength || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))) {
      return reply({ error: "กรุณาตรวจสอบหมายเหตุเอกสาร" }, 422)
    }
    if (dueOn !== undefined && dueOn !== null && (typeof dueOn !== "string" || !isDocumentDueDate(dueOn))) {
      return reply({ error: "กรุณาตรวจสอบวันครบกำหนด" }, 422)
    }

    const document = await updateArchiveDocument(id, access.user.id, access.role, {
      title: title?.trim(),
      category,
      note: note?.trim(),
      dueOn,
    })
    return reply({ document })
  } catch (error) {
    if (error instanceof DocumentEditError) return reply({ error: error.message }, error.status)
    console.error("DocLife could not update document metadata", error)
    return reply({ error: "บันทึกข้อมูลเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง" }, 503)
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
    if (access.status !== "allowed" || access.role !== "admin" || request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin) {
      return reply({ error: "บัญชีนี้ไม่มีสิทธิ์ลบเอกสารจากหน้านี้" }, 403)
    }

    const { id } = await params
    if (!isDocumentId(id)) return reply({ error: "ไม่พบเอกสาร" }, 404)
    const body = await request.json().catch(() => null)
    if (typeof body?.title !== "string" || !isDocumentTitle(body.title)) {
      return reply({ error: "กรุณายืนยันชื่อเอกสารก่อนลบ" }, 422)
    }

    await deleteArchiveDocument(id, body.title)
    after(async () => {
      await cleanDeletedDocument(id).catch((error) => console.error("DocLife could not process a document deletion", error))
    })
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof DocumentEditError) return reply({ error: error.message }, error.status)
    console.error("DocLife could not delete a document", error)
    return reply({ error: "ลบเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง" }, 503)
  }
}
