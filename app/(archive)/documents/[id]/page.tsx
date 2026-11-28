import { DocumentDetails } from "../../../components/document-details"
import { requireArchivePage } from "../../../lib/access"

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ position?: string }>
}) {
  await requireArchivePage()
  const [{ id }, { position }] = await Promise.all([params, searchParams])
  return <DocumentDetails key={`${id}:${position ?? ""}`} id={id} position={Number(position) || undefined} />
}
