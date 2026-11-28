import { DocumentDetails } from "../../../components/document-details"

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ position?: string }>
}) {
  const [{ id }, { position }] = await Promise.all([params, searchParams])
  return <DocumentDetails key={`${id}:${position ?? ""}`} id={id} position={Number(position) || undefined} />
}
