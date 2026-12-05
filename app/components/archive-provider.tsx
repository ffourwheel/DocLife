"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { bangkokDate, millisecondsUntilBangkokMidnight, uncategorizedCategoryId, type ArchiveCategory, type Document, type DocumentIndex, type Theme } from "../documents"
import type { ArchiveRole } from "../lib/access"

type ArchiveState = {
  today: string
  displayName: string
  role: ArchiveRole
  theme: Theme
  toggleTheme: () => void
  documents: Document[]
  setDocuments: React.Dispatch<React.SetStateAction<Document[]>>
  categories: ArchiveCategory[]
  setCategories: React.Dispatch<React.SetStateAction<ArchiveCategory[]>>
  categoryName: (id: string) => string
}

const ArchiveContext = createContext<ArchiveState | null>(null)

export function ArchiveProvider({ children, initialDocuments, initialCategories, initialTheme, initialToday, displayName, role }: {
  children: ReactNode
  initialDocuments: Document[]
  initialCategories: ArchiveCategory[]
  initialTheme: Theme
  initialToday: string
  displayName: string
  role: ArchiveRole
}) {
  const [documents, setDocuments] = useState(initialDocuments)
  const [categories, setCategories] = useState(initialCategories)
  const [theme, setTheme] = useState(initialTheme)
  const [today, setToday] = useState(initialToday)
  const hasPendingIndex = documents.some(({ indexStatus }) => indexStatus === "pending")

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refreshToday() {
      clearTimeout(timer)
      const now = new Date()
      setToday(bangkokDate(now))
      timer = setTimeout(refreshToday, millisecondsUntilBangkokMidnight(now))
    }
    refreshToday()
    document.addEventListener("visibilitychange", refreshToday)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", refreshToday)
    }
  }, [])

  useEffect(() => {
    if (!hasPendingIndex) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refreshIndexStates() {
      try {
        const response = await fetch("/api/documents", { signal: controller.signal })
        if (response.status === 401 || response.status === 403) {
          window.location.assign(response.status === 401 ? "/login" : "/access-denied")
          return
        }
        if (response.ok) {
          const { states }: { states: (DocumentIndex & { id: string })[] } = await response.json()
          const byId = new Map(states.map((state) => [state.id, state]))
          setDocuments((current) => {
            let changed = false
            const next = current.map((entry) => {
              const state = byId.get(entry.id)
              if (entry.indexStatus !== "pending" || !state || state.indexStatus === "pending") return entry
              changed = true
              return { ...entry, ...state }
            })
            return changed ? next : current
          })
        }
      } catch {
        // Temporary connection failures can be retried on the next poll.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refreshIndexStates, 2_500)
      }
    }
    timer = setTimeout(refreshIndexStates, 2_500)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [hasPendingIndex])

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light"
    setTheme(nextTheme)
    document.documentElement.dataset.theme = nextTheme
    document.cookie = `doclife-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`
  }

  return (
    <ArchiveContext.Provider value={{
      today, displayName, role, theme, toggleTheme, documents, setDocuments, categories, setCategories,
      categoryName: (id) => categories.find((category) => category.id === id)?.label ??
        categories.find((category) => category.id === uncategorizedCategoryId)?.label ?? "ยังไม่จัดหมวด",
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
