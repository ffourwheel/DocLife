"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { categories as initialCategories, type ArchiveCategory, type Document, type Theme } from "../documents"

export const demoUser = { name: "พัชรพล ชัยกุล", email: "patcharapon@example.com", initials: "P" }
export type Member = {
  email: string
  name: string
  role: "Admin" | "Member"
  status: "active" | "pending" | "revoked"
}

const initialMembers: Member[] = [
  { email: demoUser.email, name: demoUser.name, role: "Admin", status: "active" },
  { email: "arunee@example.com", name: "อรุณี ศิริไพศาล", role: "Member", status: "active" },
  { email: "kittiphop@example.com", name: "กิตติภพ แสงวิจิตร", role: "Member", status: "pending" },
  { email: "supitcha@example.com", name: "สุพิชญาณ์ กองเนียม", role: "Member", status: "revoked" },
]

type ArchiveState = {
  today: string
  theme: Theme
  toggleTheme: () => void
  documents: Document[]
  setDocuments: React.Dispatch<React.SetStateAction<Document[]>>
  categories: ArchiveCategory[]
  setCategories: React.Dispatch<React.SetStateAction<ArchiveCategory[]>>
  categoryName: (id: string) => string
  members: Member[]
  setMembers: React.Dispatch<React.SetStateAction<Member[]>>
}

const ArchiveContext = createContext<ArchiveState | null>(null)

export function ArchiveProvider({ children, initialDocuments, initialTheme, today }: {
  children: ReactNode
  initialDocuments: Document[]
  initialTheme: Theme
  today: string
}) {
  const [documents, setDocuments] = useState(initialDocuments)
  const [categories, setCategories] = useState<ArchiveCategory[]>([...initialCategories])
  const [members, setMembers] = useState(initialMembers)
  const [theme, setTheme] = useState(initialTheme)

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light"
    setTheme(nextTheme)
    document.documentElement.dataset.theme = nextTheme
    document.cookie = `doclife-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`
  }

  return (
    <ArchiveContext.Provider value={{
      today, theme, toggleTheme, documents, setDocuments, categories, setCategories, members, setMembers,
      categoryName: (id) => categories.find((category) => category.id === id)?.label ?? "ยังไม่จัดหมวด",
    }}>
      {children}
    </ArchiveContext.Provider>
  )
}

export function useArchive() {
  const archive = useContext(ArchiveContext)
  if (!archive) throw new Error("ArchiveProvider is required")
  return archive
}
