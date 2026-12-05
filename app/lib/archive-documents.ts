import { createHash } from "node:crypto"
import type { PoolClient } from "pg"
import { documentSearchTerms, normalizeDisplayText, normalizeSearchName, parseDocumentQuery, searchSnippet } from "../document-search"
import { bangkokDate, documentFileUrl, type Document, type DocumentLocation, type DocumentSearchResult, type FileType, type IndexError, type IndexStatus } from "../documents"
import type { ArchiveRole, ArchiveUser } from "./access"
import { getDatabase } from "./auth"
import { embeddingModel, localEmbeddings } from "./local-embeddings"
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

type SearchMode = "keyword" | "semantic" | "hybrid"
type SearchRow = ArchiveRow & {
  keyword: { position: number; label: string; heading: string | null; text: string; exact_reference: boolean | null } | null
  semantic: { position: number; label: string; heading: string | null; text: string; rank: number } | null
}

export async function searchArchiveDocuments(
  user: ArchiveUser, role: ArchiveRole, query: string, category: string, type: FileType | "",
  { mode = "hybrid", signal }: { mode?: SearchMode; signal?: AbortSignal } = {},
) {
  const { terms, reference } = parseDocumentQuery(query)
  if (!terms.length) return { results: [], semanticAvailable: true }
  const [vector] = mode === "keyword" ? [] : await localEmbeddings("query", [query], signal) ?? []
  const includeKeyword = mode !== "semantic"
  if (!includeKeyword && !vector) return { results: [], semanticAvailable: false }
  const values: unknown[] = [user.id, category, type]
  if (includeKeyword) values.push(terms, reference ?? null)
  const vectorParameter = values.length + 1
  if (vector) values.push(vector, embeddingModel)
  const lexical = `keyword AS (
    SELECT DISTINCT ON (location.document_id) location.document_id, position, label, heading, text,
           $5::text = ANY(location.terms) AS exact_reference
    FROM eligible JOIN archive_document_locations location ON location.document_id = eligible.id
    WHERE location.terms @> $4::text[]
    ORDER BY location.document_id, exact_reference DESC NULLS LAST, position
  )`
  const semantic = `best_passages AS (
    SELECT DISTINCT ON (vectors.document_id) vectors.document_id, vectors.position, vectors.passage,
           vectors.embedding <=> $${vectorParameter}::vector AS distance
    FROM eligible JOIN archive_document_vectors vectors ON vectors.document_id = eligible.id
    WHERE vectors.model = $${vectorParameter + 1}
    ORDER BY vectors.document_id, distance, vectors.position, vectors.start_offset
  ), semantic AS (
    SELECT best_passages.document_id, best_passages.position, location.label, location.heading, passage AS text,
           row_number() OVER (ORDER BY distance, best_passages.document_id)::integer AS rank
    FROM best_passages JOIN archive_document_locations location USING (document_id, position)
    ORDER BY distance, best_passages.document_id LIMIT 50
  )`
  const { rows } = await getDatabase().query<SearchRow>(
    `WITH eligible AS MATERIALIZED (
       SELECT ${fields} FROM archive_documents
       WHERE ready_at IS NOT NULL AND ($2 = '' OR category = $2) AND ($3 = '' OR type = $3)
         AND EXISTS (SELECT 1 FROM memberships WHERE user_id = $1 AND status = 'active')
     )${includeKeyword ? `, ${lexical}` : ""}${vector ? `, ${semantic}` : ""}
     SELECT eligible.*, ${includeKeyword ? "to_jsonb(keyword)" : "NULL"} AS keyword,
            ${vector ? "to_jsonb(semantic)" : "NULL"} AS semantic
     FROM eligible
     ${includeKeyword ? "LEFT JOIN keyword ON keyword.document_id = eligible.id" : ""}
     ${vector ? `${includeKeyword ? "LEFT JOIN" : "JOIN"} semantic ON semantic.document_id = eligible.id` : ""}
     ORDER BY ready_at DESC, id DESC`,
    values,
  )

  const queryName = normalizeSearchName(query)
  const keywords = rows.flatMap((row) => {
    if (mode === "semantic") return []
    const titleTerms = documentSearchTerms(row.title)
    const filenameTerms = documentSearchTerms(row.filename)
    const metadata = [...titleTerms, ...filenameTerms]
    const metadataMatch = terms.every((term) => metadata.includes(term))
    const exactTitle = normalizeSearchName(row.title) === queryName
    const filename = normalizeSearchName(row.filename)
    const exactFilename = filename === queryName || filename.replace(/\.(pdf|docx)$/u, "") === queryName
    const exactMetadata = exactTitle || exactFilename || (!!reference && metadata.includes(reference))
    if (!metadataMatch && !row.keyword && !exactMetadata) return []
    const location = row.keyword && (!exactMetadata || row.keyword.exact_reference) ? row.keyword : undefined
    const titleMatches = exactTitle || (!exactFilename &&
      (reference && exactMetadata ? titleTerms.includes(reference) : terms.some((term) => titleTerms.includes(term))))
    const exact = exactMetadata || row.keyword?.exact_reference === true
    return [{ id: row.id, location, text: location?.text ?? (titleMatches ? row.title : row.filename),
      exact, tier: exactMetadata ? 0 : exact ? 1 : metadataMatch ? 2 : 3 }]
  }).sort((a, b) => a.tier - b.tier)

  const keywordById = new Map(keywords.map((entry, index) => [entry.id, { ...entry, rank: index + 1 }]))
  const rrfScore = (rank?: number) => rank === undefined ? 0 : 1 / (60 + rank)
  const results = rows.flatMap((row) => {
    const keyword = keywordById.get(row.id)
    const semanticMatch = row.semantic
    if (!keyword && !semanticMatch) return []
    const location = keyword ? keyword.location : semanticMatch
    const result: DocumentSearchResult = {
      ...toDocument(row, role === "admin" || row.uploader_id === user.id),
      matchText: keyword ? searchSnippet(keyword.text, query) : normalizeDisplayText(semanticMatch!.text).replace(/\s+/gu, " ").trim(),
      location: location ? { position: location.position, label: location.label, heading: location.heading ?? undefined } : undefined,
    }
    return [{ result, exactTier: keyword?.exact ? keyword.tier : 2,
      score: rrfScore(keyword?.rank) + rrfScore(semanticMatch?.rank) }]
  }).sort((a, b) => a.exactTier - b.exactTier || b.score - a.score).map(({ result }) => result)
  return { results, semanticAvailable: mode === "keyword" || !!vector }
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
  changes: { title?: string; category?: string; note?: string; dueOn?: string | null },
) {
  const database = getDatabase()
  const { rows: [updated] } = await database.query<ArchiveRow>(
    `UPDATE archive_documents
     SET title = COALESCE($4, title), category = COALESCE($5, category),
         note = CASE WHEN $6::text IS NULL THEN note ELSE NULLIF($6, '') END,
         due_on = CASE WHEN $7::boolean THEN $8::date ELSE due_on END
     WHERE id = $1 AND ready_at IS NOT NULL AND ($3::boolean OR uploader_id = $2)
     RETURNING ${fields}`,
    [id, userId, role === "admin", changes.title, changes.category, changes.note, changes.dueOn !== undefined, changes.dueOn],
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
