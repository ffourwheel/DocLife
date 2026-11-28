import { DocumentLibrary } from "../components/document-library"
import { requireArchivePage } from "../lib/access"

export default async function Home() {
  await requireArchivePage()
  return <DocumentLibrary />
}
