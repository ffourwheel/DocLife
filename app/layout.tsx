import type { Metadata } from "next"
import { cookies } from "next/headers"
import "@fontsource/kanit/400.css"
import "@fontsource/kanit/500.css"
import "@fontsource/kanit/600.css"
import "./globals.css"
import { ArchiveProvider } from "./components/archive-provider"
import { bangkokDate, sampleDocuments } from "./documents"

export const metadata: Metadata = {
  title: "DocLife",
  description: "คลังเอกสารและวันครบกำหนดของครอบครัว",
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = (await cookies()).get("doclife-theme")?.value === "dark" ? "dark" : "light"
  const today = bangkokDate(new Date())

  return (
    <html lang="th" data-theme={theme}>
      <body>
        <ArchiveProvider initialTheme={theme} initialDocuments={sampleDocuments(today)} today={today}>
          {children}
        </ArchiveProvider>
      </body>
    </html>
  )
}
