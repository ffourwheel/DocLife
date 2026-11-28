import { DocumentManager } from "../../../components/admin/document-manager"
import { requireArchivePage } from "../../../lib/access"

export default async function DocumentsPage() {
  await requireArchivePage("admin")
  return <DocumentManager />
}
