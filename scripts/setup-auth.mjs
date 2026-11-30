import { getMigrations } from "better-auth/db/migration"
import { Pool } from "pg"

if (!process.env.DATABASE_URL && !process.env.PGHOST) {
  throw new Error("Set DATABASE_URL or PGHOST before running db:setup")
}

const database = new Pool({ connectionString: process.env.DATABASE_URL })

try {
  const connection = await database.connect()
  try {
    await connection.query("SELECT pg_advisory_lock(638571702)")
    const migrations = await getMigrations({ database })
    await migrations.runMigrations()

    await connection.query(`CREATE TABLE IF NOT EXISTS memberships (
      email text PRIMARY KEY CHECK (email = lower(btrim(email))),
      user_id text UNIQUE REFERENCES "user"(id),
      role text NOT NULL CHECK (role IN ('admin', 'member')),
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
      CHECK (status <> 'active' OR user_id IS NOT NULL)
    )`)

    await connection.query(`CREATE TABLE IF NOT EXISTS archive_documents (
      id uuid PRIMARY KEY,
      object_key text NOT NULL UNIQUE,
      fingerprint text NOT NULL,
      title text NOT NULL,
      filename text NOT NULL,
      type text NOT NULL CHECK (type IN ('PDF', 'DOCX')),
      category text NOT NULL,
      size integer NOT NULL CHECK (size > 0 AND size <= 26214400),
      page_count integer,
      due_on date,
      uploader_id text NOT NULL REFERENCES "user"(id),
      uploader_name text NOT NULL,
      upload_started_at timestamptz NOT NULL DEFAULT now(),
      ready_at timestamptz,
      CHECK ((type = 'PDF' AND page_count IS NOT NULL AND page_count BETWEEN 1 AND 100)
        OR (type = 'DOCX' AND page_count IS NULL))
    )`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_documents_pending_idx
      ON archive_documents (upload_started_at) WHERE ready_at IS NULL`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_documents_ready_idx
      ON archive_documents (ready_at DESC, id DESC) WHERE ready_at IS NOT NULL`)
    const { rowCount } = await connection.query("SELECT 1 FROM memberships LIMIT 1")
    if (rowCount === 0) {
      const email = process.env.DOCLIFE_INITIAL_ADMIN_EMAIL?.trim().toLowerCase()
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Set DOCLIFE_INITIAL_ADMIN_EMAIL to the first admin's Google email")
      }
      await connection.query("INSERT INTO memberships (email, role) VALUES ($1, 'admin')", [email])
    }
  } finally {
    await connection.query("SELECT pg_advisory_unlock(638571702)").finally(() => connection.release())
  }
  console.log("DocLife database is ready")
} finally {
  await database.end()
}
