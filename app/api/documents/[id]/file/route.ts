import { isDocumentId } from "../../../../documents"
import { readArchiveAccess } from "../../../../lib/access"
import { findOriginal } from "../../../../lib/archive-documents"
import { documentMimeTypes, readOriginal } from "../../../../lib/object-storage"

export const runtime = "nodejs"

type RouteContext = { params: Promise<{ id: string }> }
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "frame-ancestors 'self'",
}

function errorReply(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: privateHeaders })
}

function resolveRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value)
  if (!match || (!match[1] && !match[2])) return
  const [, first, last] = match
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(size - 1, Number(last)) : size - 1
  if (start >= size || start > end) return
  return { start, end }
}

function contentDisposition(mode: "inline" | "attachment", filename: string) {
  const fallback = filename.replace(/[^a-zA-Z0-9._ -]/g, "_")
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase())
  return mode + '; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status === "signed-out") return errorReply("กรุณาเข้าสู่ระบบอีกครั้ง", 401)
    if (access.status !== "allowed") return errorReply("บัญชีนี้ไม่มีสิทธิ์เปิดเอกสาร", 403)

    const { id } = await params
    const file = isDocumentId(id) ? await findOriginal(id) : undefined
    if (!file) return errorReply("ไม่พบไฟล์ต้นฉบับ", 404)

    const headers = new Headers(privateHeaders)
    const pdf = file.type === "PDF"
    if (pdf) headers.set("Accept-Ranges", "bytes")
    headers.set("Content-Type", documentMimeTypes[file.type])
    const attachment = !pdf || new URL(request.url).searchParams.get("download") === "1"
    headers.set("Content-Disposition", contentDisposition(attachment ? "attachment" : "inline", file.filename))

    const rangeHeader = pdf && !request.headers.has("if-range") ? request.headers.get("range") : null
    const range = rangeHeader === null ? undefined : resolveRange(rangeHeader, file.size)
    if (rangeHeader !== null && !range) {
      headers.set("Content-Range", "bytes */" + file.size)
      return new Response(null, { status: 416, headers })
    }

    const byteRange = range && `bytes=${range.start}-${range.end}`
    const original = await readOriginal(file.object_key, byteRange, request.signal)
    const length = range ? range.end - range.start + 1 : file.size
    const contentRange = range && `bytes ${range.start}-${range.end}/${file.size}`
    if (!original.Body) throw new Error("Storage response was missing its body")
    const body = original.Body.transformToWebStream()
    if (original.ContentLength !== length || original.ContentRange !== contentRange) {
      await body.cancel()
      throw new Error("Storage response did not match the document byte range")
    }

    headers.set("Content-Length", String(length))
    if (contentRange) headers.set("Content-Range", contentRange)
    return new Response(body, { status: range ? 206 : 200, headers })
  } catch (error) {
    if (typeof error === "object" && error && "name" in error && error.name === "NoSuchKey") {
      return errorReply("ไม่พบไฟล์ต้นฉบับ", 404)
    }
    console.error("DocLife could not read an original", error)
    return errorReply("เปิดไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง", 503)
  }
}
