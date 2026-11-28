import { redirect } from "next/navigation"
import { SignIn } from "../components/access-screens"
import { getPageAccess } from "../lib/access"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const access = await getPageAccess()
  if (access.status === "allowed") redirect("/")
  if (access.status === "denied") redirect("/access-denied")
  return <SignIn failed={Boolean((await searchParams).error)} />
}
