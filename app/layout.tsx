import type { Metadata } from "next"
import { cookies } from "next/headers"
import "@fontsource/kanit/400.css"
import "@fontsource/kanit/500.css"
import "@fontsource/kanit/600.css"
import "./globals.css"

export const metadata: Metadata = {
  title: "DocLife",
  description: "คลังเอกสารและวันครบกำหนดของครอบครัว",
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = (await cookies()).get("doclife-theme")?.value === "dark" ? "dark" : "light"

  return (
    <html lang="th" data-theme={theme}>
      <body>
        {children}
      </body>
    </html>
  )
}
