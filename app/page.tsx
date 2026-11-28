import { cookies } from "next/headers"
import { DocumentLibrary } from "./document-library"
import { bangkokDate, sampleDocuments } from "./documents"

export default async function Home() {
  const today = bangkokDate(new Date())
  const theme = (await cookies()).get("doclife-theme")?.value === "dark" ? "dark" : "light"

  return <DocumentLibrary initialTheme={theme} initialDocuments={sampleDocuments(today)} today={today} />
}
