import { cookies } from "next/headers"
import { AppShell } from "../components/app-shell"
import { ArchiveProvider } from "../components/archive-provider"
import { bangkokDate, sampleDocuments } from "../documents"
import { requireArchivePage } from "../lib/access"

export default async function ArchiveLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireArchivePage()
  const theme = (await cookies()).get("doclife-theme")?.value === "dark" ? "dark" : "light"
  const today = bangkokDate(new Date())
  const displayName = user.name.trim() || user.email

  return (
    <ArchiveProvider key={user.id} initialTheme={theme} initialDocuments={sampleDocuments(today)} today={today} displayName={displayName}>
      <AppShell role={role}>{children}</AppShell>
    </ArchiveProvider>
  )
}
