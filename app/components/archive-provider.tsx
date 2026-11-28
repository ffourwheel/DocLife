"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { categories as initialCategories, type ArchiveCategory, type Document, type Theme } from "../documents"

type ArchiveState = {
  today: string
  displayName: string
  theme: Theme
  toggleTheme: () => void
  documents: Document[]
  setDocuments: React.Dispatch<React.SetStateAction<Document[]>>
  categories: ArchiveCategory[]
  setCategories: React.Dispatch<React.SetStateAction<ArchiveCategory[]>>
  categoryName: (id: string) => string
}

const ArchiveContext = createContext<ArchiveState | null>(null)

export function ArchiveProvider({ children, initialDocuments, initialTheme, today, displayName }: {
  children: ReactNode
  initialDocuments: Document[]
  initialTheme: Theme
  today: string
  displayName: string
}) {
  const [documents, setDocuments] = useState(initialDocuments)
  const [categories, setCategories] = useState<ArchiveCategory[]>([...initialCategories])
  const [theme, setTheme] = useState(initialTheme)

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light"
    setTheme(nextTheme)
    document.documentElement.dataset.theme = nextTheme
    document.cookie = `doclife-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`
  }

  return (
    <ArchiveContext.Provider value={{
      today, displayName, theme, toggleTheme, documents, setDocuments, categories, setCategories,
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
