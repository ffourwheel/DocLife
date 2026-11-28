import { redirect } from "next/navigation"
import { AccessDenied } from "../components/access-screens"
import { getPageAccess } from "../lib/access"

export default async function AccessDeniedPage() {
  const access = await getPageAccess()
  if (access.status === "signed-out") redirect("/login")
  if (access.status === "allowed") redirect("/")
  return <AccessDenied email={access.email} />
}
