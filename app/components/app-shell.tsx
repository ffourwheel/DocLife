"use client"

import { CalendarDays, ChevronDown, FileText, FolderClosed, LogOut, Menu, Moon, Sun, Tag, Users } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { demoUser, useArchive } from "./archive-provider"
import { Brand } from "./brand"

const archiveLinks = [
  { href: "/", label: "คลังเอกสาร", icon: FolderClosed },
  { href: "/due", label: "ครบกำหนด", icon: CalendarDays },
]
const adminLinks = [
  { href: "/admin/members", label: "สมาชิก", icon: Users },
  { href: "/admin/documents", label: "เอกสาร", icon: FileText },
  { href: "/admin/categories", label: "หมวดหมู่", icon: Tag },
]

function Sidebar({ pathname }: { pathname: string }) {
  function navLink({ href, label, icon: Icon }: (typeof archiveLinks)[number]) {
    const active = pathname === href || (href === "/" && pathname.startsWith("/documents/"))
    return <Link className="nav-link" key={href} href={href} aria-current={active ? "page" : undefined}><Icon size={23} aria-hidden="true" />{label}</Link>
  }

  return (
    <nav className="sidebar" aria-label="เมนูหลัก">
      {archiveLinks.map(navLink)}
      <div className="nav-divider" />
      <p className="nav-label">หลังบ้าน</p>
      {adminLinks.map(navLink)}
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useArchive()
  const ThemeIcon = theme === "dark" ? Sun : Moon

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <details className="account-menu" onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
        }}>
          <summary className="account-toggle"><span className="avatar">{demoUser.initials}</span><span className="account-name">{demoUser.name}</span><ChevronDown size={19} aria-hidden="true" /></summary>
          <div className="drop-menu">
            <button type="button" onClick={toggleTheme}><ThemeIcon size={17} />{theme === "dark" ? "ใช้ธีมสว่าง" : "ใช้ธีมมืด"}</button>
            <Link href="/login"><LogOut size={17} />ออกจากระบบ</Link>
          </div>
        </details>
      </header>
      <Sidebar pathname={pathname} />
      <details className="mobile-nav" key={pathname}>
        <summary><Menu size={20} />เมนู DocLife<ChevronDown size={16} /></summary>
        <Sidebar pathname={pathname} />
      </details>
      <main className="workspace">{children}</main>
    </div>
  )
}
