import { DocumentDetails } from "../../../components/document-details"
import { readSearchFilters, searchHighlights, searchParamsFor, searchSnippet } from "../../../document-search"
import { isDocumentId } from "../../../documents"
import { requireArchivePage } from "../../../lib/access"
import { findDocumentLocation } from "../../../lib/archive-documents"

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireArchivePage()
  const [{ id }, values] = await Promise.all([params, searchParams])
  const filters = readSearchFilters(values)
  const position = typeof values.position === "string" && /^[1-9]\d{0,4}$/.test(values.position) ? Number(values.position) : undefined
  const location = isDocumentId(id) ? await findDocumentLocation(id, position) : undefined
  const snippet = position && filters.q && location ? searchSnippet(location.text, filters.q) : undefined
  const excerpt = snippet && searchHighlights(snippet, filters.q).length ? snippet : undefined
  const filterParams = searchParamsFor(filters).toString()
  const preview = location ? { ...location, text: location.type === "DOCX" ? location.text : "" } : undefined
  return <DocumentDetails key={`${id}:${position ?? ""}`} id={id} position={position} location={preview} excerpt={excerpt} query={filters.q} filterParams={filterParams} />
}
