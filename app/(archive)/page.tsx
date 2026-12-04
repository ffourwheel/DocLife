import { DocumentLibrary } from "../components/document-library"
import { readSearchFilters } from "../document-search"
import { requireArchivePage } from "../lib/access"

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireArchivePage()
  return <DocumentLibrary initialFilters={readSearchFilters(await searchParams)} />
}
