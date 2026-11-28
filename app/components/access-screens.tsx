"use client"

import { LockKeyhole, Shield } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { Brand } from "./brand"
import { Button } from "./ui"

function GoogleMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.7c3.9-3.6 6-8.8 6-14.9Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.6-5l-6.7-5a12.3 12.3 0 0 1-18.3-6H5.8v5.2A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.6 28a12 12 0 0 1 0-8V14.8H5.8a20 20 0 0 0 0 18.4l6.8-5.2Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 14.8l6.8 5.2A12 12 0 0 1 24 12Z" />
    </svg>
  )
}

export function SignIn() {
  const [message, setMessage] = useState("")
  return (
    <main className="sign-in">
      <div className="sign-in-hero">
        <div className="sign-in-brand"><Brand large /><p>คลังเอกสารครอบครัว</p></div>
      </div>
      <div className="sign-in-main">
        <div className="sign-in-content">
          <h1>เข้าสู่ระบบ</h1>
          <p>ใช้บัญชี Google ที่ได้รับสิทธิ์จากผู้ดูแลคลัง</p>
          <Button variant="secondary" className="google-button" onClick={() => setMessage("หน้านี้เป็นตัวอย่าง UI สำหรับเชื่อม Google Login ผ่าน Better Auth")}>
            <GoogleMark />เข้าสู่ระบบด้วย Google
          </Button>
          {message && <p className="sign-in-message" role="status">{message}</p>}
        </div>
      </div>
    </main>
  )
}

export function AccessDenied() {
  return (
    <div className="access-screen">
      <header><Brand /></header>
      <main>
        <section className="card access-card" aria-labelledby="access-title">
          <div className="access-icon"><Shield size={51} aria-hidden="true" /><LockKeyhole size={22} aria-hidden="true" /></div>
          <h1 id="access-title">บัญชีนี้ยังไม่มีสิทธิ์เข้าคลัง</h1>
          <p>ติดต่อผู้ดูแลคลังเพื่อขอสิทธิ์ หรือเลือกบัญชี Google อื่น</p>
          <p className="guest-email">guest@example.com</p>
          <Link href="/login" className="button button-primary">ใช้บัญชี Google อื่น</Link>
        </section>
      </main>
    </div>
  )
}
