"use client"

import { ChevronDown, Ellipsis, File, Search, X } from "lucide-react"
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react"
import type { FileType } from "../documents"

export function Button({ variant = "primary", className = "", type = "button", ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) {
  return <button className={`button button-${variant} ${className}`} type={type} {...props} />
}

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="page-heading"><h1>{title}</h1>{children && <div className="heading-actions">{children}</div>}</header>
}

export function Badge({ tone = "neutral", children }: { tone?: string; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function FileIcon({ type }: { type: FileType }) {
  return <span className={`file-icon file-${type.toLowerCase()}`} aria-label={type}><File aria-hidden="true" /><span aria-hidden="true">{type}</span></span>
}

export function Select({ children, label, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return <span className="select-wrap"><select aria-label={label} {...props}>{children}</select><ChevronDown aria-hidden="true" size={16} /></span>
}

export function SearchInput({ value, onChange, placeholder, onSubmit, maxLength }: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onSubmit?: () => void
  maxLength?: number
}) {
  const field = (
    <>
      {!value && <Search className="search-icon" aria-hidden="true" size={23} />}
      <input type="search" value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && <button type="button" className="icon-button search-clear" aria-label="ล้างคำค้น" onClick={() => onChange("")}><X size={18} /></button>}
      {value && onSubmit && <button className="search-submit" type="submit" aria-label="ค้นหา"><Search size={20} /></button>}
    </>
  )

  return onSubmit
    ? <form className="search-input" role="search" onSubmit={(event) => { event.preventDefault(); onSubmit() }}>{field}</form>
    : <div className="search-input" role="search">{field}</div>
}

export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  return (
    <div className="row-menu">
      <button ref={trigger} className="icon-button" type="button" aria-label={label} popoverTarget={id}><Ellipsis size={21} /></button>
      <div id={id} ref={menu} className="drop-menu row-dropdown" popover="auto" onToggle={(event) => {
        const popup = event.currentTarget
        const anchor = trigger.current?.getBoundingClientRect()
        if (!popup.matches(":popover-open") || !anchor) return
        if (CSS.supports("position-area: bottom span-left")) return
        const below = anchor.bottom + 5
        const top = below + popup.offsetHeight <= window.innerHeight ? below : anchor.top - 5 - popup.offsetHeight
        popup.style.left = `${Math.max(8, anchor.right - popup.offsetWidth)}px`
        popup.style.top = `${Math.max(8, top)}px`
      }} onClick={(event) => {
        if ((event.target as Element).closest("button, a")) {
          menu.current?.hidePopover()
          trigger.current?.focus()
        }
      }}>{children}</div>
    </div>
  )
}

export function Modal({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const box = dialog.current
    const trigger = document.activeElement
    box?.showModal()
    return () => {
      box?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog ref={dialog} className="modal" aria-labelledby={id} onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      onClick={(event) => { if (!busy && event.target === event.currentTarget) onClose() }}>
      <div className="modal-inner">
        <div className="modal-heading"><h2 id={id}>{title}</h2><button className="icon-button" type="button" aria-label="ปิด" onClick={onClose} disabled={busy}><X size={21} /></button></div>
        {children}
      </div>
    </dialog>
  )
}

export function ConfirmDialog({ title, children, action, onClose, onConfirm, busy = false, error }: {
  title: string
  children: ReactNode
  action: string
  onClose: () => void
  onConfirm: () => void
  busy?: boolean
  error?: string
}) {
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <p className="muted">{children}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose} disabled={busy}>ยกเลิก</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>{action}</Button>
      </div>
    </Modal>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="card empty-state"><p>{children}</p></div>
}
