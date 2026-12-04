import { createHash } from "node:crypto"
import type { PoolClient } from "pg"
import { documentSearchTerms, parseDocumentQuery, searchSnippet } from "../document-search"
import { bangkokDate, documentFileUrl, type Document, type DocumentLocation, type DocumentSearchResult, type FileType, type IndexError, type IndexStatus } from "../documents"
import type { ArchiveRole, ArchiveUser } from "./access"
import { getDatabase } from "./auth"
import { UploadError, type readDocumentUpload } from "./document-upload"
import { getObjectStorage, removeOriginal, storeOriginal } from "./object-storage"

type Upload = Awaited<ReturnType<typeof readDocumentUpload>>
type IndexRow = { index_status: IndexStatus; index_error: IndexError | null; unreadable_pages: number | null }
type ArchiveRow = IndexRow & {
  id: string
  type: FileType
  title: string
  note: string | null
  filename: string
  category: string
  size: number
  uploader_name: string
  uploader_id: string
  due_on: string | null
  page_count: number | null
  ready_at: Date | null
}

const indexFields = "index_status, index_error, unreadable_pages"
const fields = `id, type, title, note, filename, category, size, uploader_id, uploader_name, due_on::text, page_count, ready_at, ${indexFields}`

function indexState(row: IndexRow) {
  return {
    indexStatus: row.index_status,
    indexError: row.index_error ?? undefined,
    unreadablePages: row.unreadable_pages ?? undefined,
  }
}

function toDocument(row: ArchiveRow, canEdit: boolean): Document {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    note: row.note ?? undefined,
    canEdit,
    filename: row.filename,
    category: row.category,
    size: row.size,
    addedOn: bangkokDate(row.ready_at!),
    uploadedBy: row.uploader_name,
    dueOn: row.due_on ?? undefined,
    pageCount: row.page_count ?? undefined,
    fileUrl: documentFileUrl(row.id),
    ...indexState(row),
  }
}

export async function listArchiveDocuments(userId: string, role: ArchiveRole) {
  const { rows } = await getDatabase().query<ArchiveRow>(
    `SELECT ${fields} FROM archive_documents WHERE ready_at IS NOT NULL ORDER BY ready_at DESC, id DESC`,
  )
  return rows.map((row) => toDocument(row, role === "admin" || row.uploader_id === userId))
}

export async function listArchiveIndexStates() {
  const { rows } = await getDatabase().query<IndexRow & { id: string }>(
    `SELECT id, ${indexFields} FROM archive_documents WHERE ready_at IS NOT NULL`,
  )
  return rows.map((row) => ({ id: row.id, ...indexState(row) }))
}

export async function searchArchiveDocuments(user: ArchiveUser, role: ArchiveRole, query: string, category: string, type: FileType | "") {
  const { terms, reference } = parseDocumentQuery(query)
  if (!terms.length) return []

  const { rows } = await getDatabase().query<ArchiveRow & {
    position: number | null; label: string | null; heading: string | null; text: string | null; exact_reference: boolean | null
  }>(
    `WITH matches AS (
      SELECT DISTINCT ON (location.document_id) location.document_id, position, label, heading, text,
             $2::text = ANY(terms) AS exact_reference
      FROM archive_document_locations location
      JOIN archive_documents document ON document.id = location.document_id
      WHERE location.terms @> $1::text[] AND document.ready_at IS NOT NULL
        AND ($3 = '' OR document.category = $3) AND ($4 = '' OR document.type = $4)
      ORDER BY location.document_id, exact_reference DESC NULLS LAST, position
    )
    SELECT ${fields}, position, label, heading, matches.text, exact_reference
    FROM archive_documents LEFT JOIN matches ON matches.document_id = archive_documents.id
    WHERE ready_at IS NOT NULL AND ($3 = '' OR category = $3) AND ($4 = '' OR type = $4)
    ORDER BY ready_at DESC, id DESC`,
    [terms, reference ?? null, category, type],
  )

  return rows.flatMap((row) => {
    const titleTerms = documentSearchTerms(row.title)
    const filenameTerms = documentSearchTerms(row.filename)
    const metadata = [...titleTerms, ...filenameTerms]
    const metadataMatch = terms.every((term) => metadata.includes(term))
    if (!metadataMatch && !row.text) return []
    const exactMetadata = !!reference && metadata.includes(reference)
    const useLocation = !!row.text && (!exactMetadata || row.exact_reference)
    const titleMatches = reference && exactMetadata ? titleTerms.includes(reference) : terms.some((term) => titleTerms.includes(term))
    const result: DocumentSearchResult = {
      ...toDocument(row, role === "admin" || row.uploader_id === user.id),
      matchText: searchSnippet(useLocation ? row.text! : titleMatches ? row.title : row.filename, query),
      location: useLocation ? { position: row.position!, label: row.label!, heading: row.heading ?? undefined } : undefined,
    }
    return [{ result, rank: exactMetadata || row.exact_reference ? 0 : metadataMatch ? 1 : 2 }]
  }).sort((a, b) => a.rank - b.rank).map(({ result }) => result)
}

export async function findDocumentLocation(id: string, position?: number) {
  const { rows: [location] } = await getDatabase().query<DocumentLocation & { hasNext: boolean; type: FileType }>(
    `SELECT location.position, location.label, location.heading, location.text, document.type,
       document.type = 'DOCX' AND EXISTS (SELECT 1 FROM archive_document_locations following
         WHERE following.document_id = location.document_id AND following.position = location.position + 1) AS "hasNext"
     FROM archive_document_locations location JOIN archive_documents document ON document.id = location.document_id
     WHERE document.id = $1 AND document.ready_at IS NOT NULL
       AND (position = $2 OR ($2::integer IS NULL AND document.type = 'DOCX'))
     ORDER BY position LIMIT 1`,
    [id, position ?? null],
  )
  return location ? { ...location, heading: location.heading ?? undefined } : undefined
}

export class DocumentEditError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function updateArchiveDocument(
  id: string,
  userId: string,
  role: ArchiveRole,
  changes: { title?: string; category?: string; note?: string },
) {
  const database = getDatabase()
  const { rows: [updated] } = await database.query<ArchiveRow>(
    `UPDATE archive_documents
     SET title = COALESCE($4, title), category = COALESCE($5, category),
         note = CASE WHEN $6::text IS NULL THEN note ELSE NULLIF($6, '') END
     WHERE id = $1 AND ready_at IS NOT NULL AND ($3::boolean OR uploader_id = $2)
     RETURNING ${fields}`,
    [id, userId, role === "admin", changes.title, changes.category, changes.note],
  ).catch((error) => {
    if (error?.code === "23503" && error.constraint === "archive_documents_category_fk") {
      throw new DocumentEditError("หมวดหมู่นี้ไม่มีแล้ว กรุณาเลือกหมวดหมู่ใหม่", 422)
    }
    throw error
  })

  if (updated) return toDocument(updated, true)
  const { rowCount } = await database.query("SELECT 1 FROM archive_documents WHERE id = $1 AND ready_at IS NOT NULL", [id])
  if (rowCount) throw new DocumentEditError("บัญชีนี้ไม่มีสิทธิ์แก้ไขเอกสารนี้", 403)
  throw new DocumentEditError("ไม่พบเอกสาร", 404)
}

export async function findOriginal(id: string) {
  const { rows } = await getDatabase().query<Pick<ArchiveRow, "filename" | "type" | "size"> & { object_key: string }>(
    "SELECT object_key, filename, type, size FROM archive_documents WHERE id = $1 AND ready_at IS NOT NULL",
    [id],
  )
  return rows[0]
}

export async function inTransaction<T>(operation: (connection: PoolClient) => Promise<T>) {
  const connection = await getDatabase().connect()
  let destroy = false
  try {
    await connection.query("BEGIN")
    const result = await operation(connection)
    await connection.query("COMMIT")
    return result
  } catch (error) {
    try {
      await connection.query("ROLLBACK")
    } catch {
      destroy = true
    }
    throw error
  } finally {
    connection.release(destroy)
  }
}

async function lockDocumentId(connection: PoolClient, id: string) {
  // A retried upload and a delete must agree on whether this ID has been retired.
  await connection.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 638571703))", [id.toLowerCase()])
}

export async function deleteArchiveDocument(id: string, confirmedTitle: string) {
  await inTransaction(async (connection) => {
    await lockDocumentId(connection, id)
    const { rows: [document] } = await connection.query<{ title: string; object_key: string }>(
      "SELECT title, object_key FROM archive_documents WHERE id = $1 AND ready_at IS NOT NULL FOR UPDATE",
      [id],
    )
    if (!document) {
      const { rowCount } = await connection.query("SELECT 1 FROM archive_document_deletions WHERE id = $1", [id])
      if (rowCount) return // A retry after a lost response is already complete from the caller's perspective.
      throw new DocumentEditError("ไม่พบเอกสาร", 404)
    }
    if (document.title !== confirmedTitle) {
      throw new DocumentEditError("ชื่อเอกสารมีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่และยืนยันอีกครั้ง", 409)
    }

    await connection.query("INSERT INTO archive_document_deletions (id, object_key) VALUES ($1, $2)", [id, document.object_key])
    // Document-owned rows should reference this parent with ON DELETE CASCADE.
    await connection.query("DELETE FROM archive_documents WHERE id = $1", [id])
  })
}

export async function cleanDeletedDocument(id: string) {
  await inTransaction(async (connection) => {
    const { rows: [pending] } = await connection.query<{ object_key: string }>(
      `SELECT object_key FROM archive_document_deletions WHERE id = $1
       AND object_key IS NOT NULL AND retry_at <= now() FOR UPDATE SKIP LOCKED`, [id],
    )
    if (!pending) return

    try {
      await removeOriginal(pending.object_key)
    } catch (error) {
      await connection.query(
        `UPDATE archive_document_deletions SET attempts = LEAST(attempts + 1, 8),
         retry_at = now() + LEAST(3600, 30 * (1 << attempts)) * interval '1 second' WHERE id = $1`, [id],
      )
      console.error("DocLife queued a deleted original for retry", id, error)
      return
    }

    // Keep only the retired ID and scheduling fields so stale uploads cannot recreate this document.
    await connection.query("UPDATE archive_document_deletions SET object_key = NULL WHERE id = $1", [id])
  })
}

export async function cleanDeletedDocuments() {
  const { rows } = await getDatabase().query<{ id: string }>(
    `SELECT id FROM archive_document_deletions WHERE object_key IS NOT NULL AND retry_at <= now()
     ORDER BY retry_at, id LIMIT 4`,
  )
  const attempts = await Promise.allSettled(rows.map(({ id }) => cleanDeletedDocument(id)))
  for (const attempt of attempts) {
    if (attempt.status === "rejected") console.error("DocLife could not process a document deletion", attempt.reason)
  }
}

async function cleanUpload(id: string, staleOnly: boolean) {
  await inTransaction(async (connection) => {
    const { rows: [pending] } = await connection.query<{ object_key: string }>(
      `SELECT object_key FROM archive_documents WHERE id = $1 AND ready_at IS NULL
       AND (NOT $2::boolean OR upload_started_at < now() - interval '15 minutes') FOR UPDATE SKIP LOCKED`,
      [id, staleOnly],
    )
    if (!pending) return
    await removeOriginal(pending.object_key)
    await connection.query("DELETE FROM archive_documents WHERE id = $1", [id])
  })
}

export async function cleanStaleUploads() {
  const { rows } = await getDatabase().query<{ id: string }>(
    `SELECT id FROM archive_documents WHERE ready_at IS NULL
     AND upload_started_at < now() - interval '15 minutes' ORDER BY upload_started_at LIMIT 4`,
  )
  const attempts = await Promise.allSettled(rows.map(({ id }) => cleanUpload(id, true)))
  for (const attempt of attempts) {
    if (attempt.status === "rejected") console.error("DocLife could not clean a pending upload", attempt.reason)
  }
}

export async function saveArchiveDocument(upload: Upload, user: ArchiveUser) {
  getObjectStorage()
  const { id, title, category, dueOn, filename, bytes, type, pageCount } = upload
  const key = "documents/" + id
  const fingerprint = createHash("sha256").update(JSON.stringify([title, category, dueOn, filename])).update(bytes).digest("hex")

  // Persist the pending row before writing to storage so a crash leaves a cleanup record.
  const registration = await inTransaction(async (connection) => {
    await lockDocumentId(connection, id)
    const { rowCount } = await connection.query("SELECT 1 FROM archive_document_deletions WHERE id = $1", [id])
    if (rowCount) throw new UploadError("เอกสารรายการนี้ถูกลบแล้ว กรุณาเลือกไฟล์ใหม่", 409)

    return connection.query(
      `INSERT INTO archive_documents (
         id, object_key, fingerprint, title, filename, type, category, size, page_count, due_on, uploader_id, uploader_name
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO UPDATE SET upload_started_at = CASE
         WHEN archive_documents.ready_at IS NULL THEN now() ELSE archive_documents.upload_started_at END
       WHERE archive_documents.uploader_id = EXCLUDED.uploader_id
         AND archive_documents.fingerprint = EXCLUDED.fingerprint`,
      [id, key, fingerprint, title, filename, type, category, bytes.length, pageCount, dueOn, user.id, user.name.trim() || user.email],
    )
  }).catch((error) => {
    if (error?.code === "23503" && error.constraint === "archive_documents_category_fk") {
      throw new UploadError("หมวดหมู่นี้ไม่มีแล้ว กรุณาเลือกหมวดหมู่อื่น", 422)
    }
    throw error
  })
  if (!registration.rowCount) throw new UploadError("รายการอัปโหลดนี้เปลี่ยนไป กรุณาเลือกไฟล์ใหม่", 409)

  let uploaded = false
  try {
    return await inTransaction(async (connection) => {
      const { rows: [entry] } = await connection.query<ArchiveRow>(
        `SELECT ${fields} FROM archive_documents WHERE id = $1 AND uploader_id = $2
         AND fingerprint = $3 FOR UPDATE`,
        [id, user.id, fingerprint],
      )
      if (!entry) throw new UploadError("อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง", 409)
      if (entry.ready_at) return { document: toDocument(entry, true), created: false }
      await storeOriginal(key, type, bytes)
      uploaded = true
      const { rows: [ready] } = await connection.query<ArchiveRow>(
        `UPDATE archive_documents SET ready_at = now() WHERE id = $1 RETURNING ${fields}`, [id],
      )
      await connection.query("INSERT INTO index_jobs (document_id) VALUES ($1)", [id])
      return { document: toDocument(ready, true), created: true }
    })
  } catch (error) {
    if (uploaded) {
      // Recheck the pending state after rollback. A lost COMMIT reply may already have published the row.
      await cleanUpload(id, false).catch((cause) => console.error("DocLife queued an upload for cleanup", cause))
    }
    throw error
  }
}
