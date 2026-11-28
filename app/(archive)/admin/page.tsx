import { redirect } from "next/navigation"
import { requireArchivePage } from "../../lib/access"

export default async function AdminPage() {
  await requireArchivePage("admin")
  redirect("/admin/members")
}
