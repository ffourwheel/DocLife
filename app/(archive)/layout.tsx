import { cookies } from "next/headers"
import { AppShell } from "../components/app-shell"
import { ArchiveProvider } from "../components/archive-provider"
import { bangkokDate } from "../documents"
import { requireArchivePage } from "../lib/access"
import { listArchiveCategories } from "../lib/archive-categories"
import { listArchiveDocuments } from "../lib/archive-documents"

export default async function ArchiveLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireArchivePage()
  const theme = (await cookies()).get("doclife-theme")?.value === "dark" ? "dark" : "light"
  const today = bangkokDate(new Date())
  const displayName = user.name.trim() || user.email
  const [documents, categories] = await Promise.all([listArchiveDocuments(user.id, role), listArchiveCategories()])

  return (
    <ArchiveProvider key={user.id} initialTheme={theme} initialDocuments={documents} initialCategories={categories} initialToday={today} displayName={displayName} role={role}>
      <AppShell role={role}>{children}</AppShell>
    </ArchiveProvider>
  )
}
