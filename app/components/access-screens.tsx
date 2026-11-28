"use client"

import { LockKeyhole, Shield } from "lucide-react"
import { useState } from "react"
import { authClient } from "../lib/auth-client"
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

function GoogleSignInButton({ switchAccount = false, failed = false }: { switchAccount?: boolean; failed?: boolean }) {
  const [pending, setPending] = useState(false)
  const [hasError, setHasError] = useState(failed)

  async function signIn() {
    setPending(true)
    setHasError(false)
    try {
      if (switchAccount) {
        const { error } = await authClient.signOut()
        if (error) throw error
      }
      const { data, error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/login?error=oauth",
      })
      if (error || !data?.url) throw new Error("Could not start Google sign-in")
    } catch {
      setHasError(true)
      setPending(false)
    }
  }

  return (
    <>
      <Button variant={switchAccount ? "primary" : "secondary"} className={switchAccount ? "" : "google-button"} disabled={pending} onClick={signIn}>
        {!switchAccount && <GoogleMark />}
        {pending ? "กำลังเปิด Google…" : switchAccount ? "ใช้บัญชี Google อื่น" : "เข้าสู่ระบบด้วย Google"}
      </Button>
      {hasError && <p className="sign-in-message" role="alert">เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
    </>
  )
}

export function SignIn({ failed }: { failed: boolean }) {
  return (
    <main className="sign-in" data-theme="light">
      <div className="sign-in-hero">
        <div className="sign-in-brand"><Brand large /><p>คลังเอกสารครอบครัว</p></div>
      </div>
      <div className="sign-in-main">
        <div className="sign-in-content">
          <h1>เข้าสู่ระบบ</h1>
          <p>ใช้บัญชี Google ที่ได้รับสิทธิ์จากผู้ดูแลคลัง</p>
          <GoogleSignInButton failed={failed} />
        </div>
      </div>
    </main>
  )
}

export function AccessDenied({ email }: { email: string }) {
  return (
    <div className="access-screen" data-theme="light">
      <header><Brand /></header>
      <main>
        <section className="card access-card" aria-labelledby="access-title">
          <div className="access-icon"><Shield size={51} aria-hidden="true" /><LockKeyhole size={22} aria-hidden="true" /></div>
          <h1 id="access-title">บัญชีนี้ยังไม่มีสิทธิ์เข้าคลัง</h1>
          <p>ติดต่อผู้ดูแลคลังเพื่อขอสิทธิ์ หรือเลือกบัญชี Google อื่น</p>
          <p className="guest-email">{email}</p>
          <GoogleSignInButton switchAccount />
        </section>
      </main>
    </div>
  )
}
