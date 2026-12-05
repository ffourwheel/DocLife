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
      note text,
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
    await connection.query("ALTER TABLE archive_documents ADD COLUMN IF NOT EXISTS note text")
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_documents_pending_idx
      ON archive_documents (upload_started_at) WHERE ready_at IS NULL`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_documents_ready_idx
      ON archive_documents (ready_at DESC, id DESC) WHERE ready_at IS NOT NULL`)
    await connection.query(`ALTER TABLE archive_documents
      ADD COLUMN IF NOT EXISTS index_status text NOT NULL DEFAULT 'pending'
        CHECK (index_status IN ('pending', 'indexed', 'partial', 'name-only', 'failed')),
      ADD COLUMN IF NOT EXISTS index_error text
        CHECK (index_error IN ('storage', 'unreadable', 'limit', 'interrupted', 'processor')),
      ADD COLUMN IF NOT EXISTS unreadable_pages integer CHECK (unreadable_pages BETWEEN 0 AND 100)`)
    await connection.query(`CREATE TABLE IF NOT EXISTS index_jobs (
      document_id uuid PRIMARY KEY REFERENCES archive_documents(id) ON DELETE CASCADE,
      attempts integer NOT NULL DEFAULT 0,
      lease_token uuid,
      run_after timestamptz NOT NULL DEFAULT now()
    )`)
    await connection.query(`CREATE INDEX IF NOT EXISTS index_jobs_due_idx ON index_jobs(run_after, document_id)`)
    await connection.query(`CREATE TABLE IF NOT EXISTS archive_document_locations (
      document_id uuid NOT NULL REFERENCES archive_documents(id) ON DELETE CASCADE,
      position integer NOT NULL CHECK (position > 0),
      label text NOT NULL,
      heading text,
      text text NOT NULL,
      terms text[] NOT NULL,
      PRIMARY KEY (document_id, position)
    )`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_document_locations_terms_idx
      ON archive_document_locations USING gin(terms)`)
    await connection.query("CREATE EXTENSION IF NOT EXISTS vector")
    await connection.query(`ALTER TABLE archive_document_locations
      ADD COLUMN IF NOT EXISTS semantic_offset integer NOT NULL DEFAULT 0 CHECK (semantic_offset >= -1)`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_document_locations_semantic_pending_idx
      ON archive_document_locations (document_id, position) WHERE semantic_offset >= 0`)
    await connection.query(`CREATE TABLE IF NOT EXISTS archive_document_vectors (
      document_id uuid NOT NULL,
      position integer NOT NULL,
      start_offset integer NOT NULL CHECK (start_offset >= 0),
      passage text NOT NULL,
      model text NOT NULL,
      embedding vector(384) NOT NULL,
      PRIMARY KEY (document_id, position, start_offset),
      FOREIGN KEY (document_id, position) REFERENCES archive_document_locations(document_id, position) ON DELETE CASCADE
    )`)
    await connection.query(`INSERT INTO index_jobs(document_id)
      SELECT id FROM archive_documents WHERE ready_at IS NOT NULL AND index_status = 'pending'
      FOR UPDATE ON CONFLICT (document_id) DO NOTHING`)
    await connection.query(`CREATE TABLE IF NOT EXISTS archive_document_deletions (
      id uuid PRIMARY KEY,
      object_key text,
      attempts integer NOT NULL DEFAULT 0,
      retry_at timestamptz NOT NULL DEFAULT now()
    )`)
    await connection.query(`CREATE INDEX IF NOT EXISTS archive_document_deletions_pending_idx
      ON archive_document_deletions (retry_at, id) WHERE object_key IS NOT NULL`)
    await connection.query(`DO $$
      BEGIN
        IF to_regclass('archive_categories') IS NULL THEN
          CREATE TABLE archive_categories (
            id text PRIMARY KEY,
            label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
            display_order bigint GENERATED ALWAYS AS IDENTITY
          );
          CREATE UNIQUE INDEX archive_categories_label_unique ON archive_categories (lower(label));
          INSERT INTO archive_categories (id, label) VALUES
            ('home', 'บ้าน'), ('car', 'รถยนต์'), ('finance', 'การเงิน'),
            ('health', 'สุขภาพ'), ('uncategorized', 'ยังไม่จัดหมวด');

          ALTER TABLE archive_documents ALTER COLUMN category SET DEFAULT 'uncategorized';
          ALTER TABLE archive_documents ADD CONSTRAINT archive_documents_category_fk
            FOREIGN KEY (category) REFERENCES archive_categories(id) ON DELETE SET DEFAULT;
          CREATE INDEX archive_documents_category_idx ON archive_documents (category);
        END IF;
      END $$`)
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
