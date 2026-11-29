import { betterAuth } from "better-auth"
import { Pool } from "pg"

let database: Pool | undefined

export function getDatabase() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString && !process.env.PGHOST) throw new Error("Set DATABASE_URL or PGHOST to connect to PostgreSQL")
  return database ??= new Pool({ connectionString })
}

function createAuth() {
  const baseURL = process.env.BETTER_AUTH_URL
  const secret = process.env.BETTER_AUTH_SECRET
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!baseURL || !secret || secret.length < 32 || !clientId || !clientSecret) {
    throw new Error("Set BETTER_AUTH_URL, BETTER_AUTH_SECRET (at least 32 characters), GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET")
  }

  return betterAuth({
    appName: "DocLife",
    baseURL,
    secret,
    database: getDatabase(),
    account: {
      accountLinking: { enabled: false },
      encryptOAuthTokens: true,
    },
    socialProviders: {
      google: {
        clientId,
        clientSecret,
        prompt: "select_account",
        requireEmailVerification: true,
        disableIdTokenSignIn: true,
      },
    },
  })
}

let auth: ReturnType<typeof createAuth> | undefined

export function getAuth() {
  return auth ??= createAuth()
}
