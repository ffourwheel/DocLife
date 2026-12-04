import { after } from "next/server"
import { readArchiveAccess } from "../../lib/access"
import { cleanStaleUploads, listArchiveIndexStates, saveArchiveDocument } from "../../lib/archive-documents"
import { readDocumentUpload, UploadError } from "../../lib/document-upload"

export const runtime = "nodejs"

function reply(body: object, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function GET(request: Request) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
    if (access.status !== "allowed") return reply({ error: "บัญชีนี้ไม่มีสิทธิ์เปิดเอกสาร" }, 403)
    return reply({ states: await listArchiveIndexStates() }, 200)
  } catch (error) {
    console.error("DocLife could not read index statuses", error)
    return reply({ error: "ตรวจสอบสถานะเอกสารไม่สำเร็จ" }, 503)
  }
}

export async function POST(request: Request) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return reply({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401)
    if (access.status !== "allowed") return reply({ error: "บัญชีนี้ไม่มีสิทธิ์อัปโหลดเอกสาร" }, 403)
    if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin) {
      return reply({ error: "ต้องอัปโหลดจากหน้าเว็บ DocLife" }, 403)
    }

    const upload = await readDocumentUpload(request)
    after(async () => {
      await cleanStaleUploads().catch((error) => console.error("DocLife could not check pending uploads", error))
    })
    const { document, created } = await saveArchiveDocument(upload, access.user)
    return reply({ document }, created ? 201 : 200)
  } catch (error) {
    if (error instanceof UploadError) return reply({ error: error.message }, error.status)
    console.error("DocLife could not save an upload", error)
    return reply({ error: "บันทึกเอกสารไม่สำเร็จ กรุณาลองอัปโหลดอีกครั้ง" }, 503)
  }
}
