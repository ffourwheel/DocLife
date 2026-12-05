import { readSearchFilters } from "../../../document-search"
import { readArchiveAccess } from "../../../lib/access"
import { searchArchiveDocuments } from "../../../lib/archive-documents"

const headers = { "Cache-Control": "private, no-store" }

export async function GET(request: Request) {
  try {
    const access = await readArchiveAccess(request.headers)
    if (access.status !== "allowed") {
      return Response.json({ error: "บัญชีนี้ไม่มีสิทธิ์ค้นหาเอกสาร" }, { headers, status: access.status === "signed-out" ? 401 : 403 })
    }
    const params = new URL(request.url).searchParams
    const { q, category, type } = readSearchFilters({ q: params.get("q"), category: params.get("category"), type: params.get("type") })
    const result = await searchArchiveDocuments(access.user, access.role, q, category, type, { signal: request.signal })
    return Response.json(result, { headers })
  } catch (error) {
    console.error("DocLife could not search the archive", error)
    return Response.json({ error: "ค้นหาเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง" }, { headers, status: 503 })
  }
}
