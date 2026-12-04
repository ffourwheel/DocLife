import { randomUUID } from "node:crypto"
import { documentSearchTerms } from "../document-search"
import type { FileType, IndexError } from "../documents"
import { inTransaction } from "./archive-documents"
import { getDatabase } from "./auth"
import { extractDocument, ExtractionError } from "./document-extraction"
import { readOriginal } from "./object-storage"

const maxAttempts = 3
type Job = { document_id: string; lease_token: string; attempts: number; object_key: string; type: FileType; size: number; page_count: number | null }

async function claimJob() {
  const { rows: [job] } = await getDatabase().query<Job>(
    `WITH next AS (
      SELECT job.document_id FROM index_jobs job JOIN archive_documents document ON document.id = job.document_id
      WHERE job.run_after <= now() AND document.ready_at IS NOT NULL
      ORDER BY job.run_after, job.document_id LIMIT 1 FOR UPDATE OF job SKIP LOCKED
    )
    UPDATE index_jobs job SET lease_token = $1, attempts = LEAST(job.attempts + 1, $2 + 1), run_after = now() + interval '2 minutes'
    FROM next JOIN archive_documents document ON document.id = next.document_id
    WHERE job.document_id = next.document_id
    RETURNING job.*, document.object_key, document.type, document.size, document.page_count`,
    [randomUUID(), maxAttempts],
  )
  return job
}

async function readJobOriginal(job: Job) {
  const signal = AbortSignal.timeout(30_000)
  try {
    const original = await readOriginal(job.object_key, undefined, signal)
    if (!original.Body) throw new Error("Missing original body")
    const stream = original.Body.transformToWebStream()
    if (original.ContentLength !== job.size) {
      await stream.cancel()
      throw new Error("Unexpected original length")
    }
    const result = Buffer.allocUnsafe(job.size)
    const reader = stream.getReader()
    const cancel = () => { void reader.cancel().catch(() => {}) }
    signal.addEventListener("abort", cancel, { once: true })
    let offset = 0
    try {
      signal.throwIfAborted()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (offset + value.byteLength > job.size) throw new Error("Oversized original body")
        result.set(value, offset)
        offset += value.byteLength
      }
      signal.throwIfAborted()
      if (offset !== job.size) throw new Error("Incomplete original body")
      return result
    } finally {
      signal.removeEventListener("abort", cancel)
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  } catch {
    throw new ExtractionError("storage")
  }
}

async function finishJob(job: Job, result?: Awaited<ReturnType<typeof extractDocument>>, error?: IndexError) {
  const locations = result?.locations.map((location) => ({ ...location, heading: location.heading ?? null, terms: documentSearchTerms(location.text) }))
  await inTransaction(async (connection) => {
    // Lock the parent before touching the job, in the same order as document deletion.
    const parent = await connection.query(
      "SELECT 1 FROM archive_documents WHERE id = $1 AND ready_at IS NOT NULL FOR UPDATE", [job.document_id],
    )
    if (!parent.rowCount) return
    const removed = await connection.query(
      "DELETE FROM index_jobs WHERE document_id = $1 AND lease_token = $2 RETURNING document_id", [job.document_id, job.lease_token],
    )
    if (!removed.rowCount) return

    await connection.query("DELETE FROM archive_document_locations WHERE document_id = $1", [job.document_id])
    if (locations?.length) {
      await connection.query(
        `INSERT INTO archive_document_locations (document_id, position, label, heading, text, terms)
         SELECT $1, position, label, heading, text, terms
         FROM jsonb_to_recordset($2::jsonb) AS source(position integer, label text, heading text, text text, terms text[])`,
        [job.document_id, JSON.stringify(locations)],
      )
    }
    await connection.query(
      "UPDATE archive_documents SET index_status = $2, index_error = $3, unreadable_pages = $4 WHERE id = $1",
      [job.document_id, result?.status ?? "failed", error ?? null, result?.unreadablePages ?? null],
    )
  })
}

export async function processDocumentIndexJob() {
  const job = await claimJob()
  if (!job) return false
  if (job.attempts > maxAttempts) {
    await finishJob(job, undefined, "interrupted")
    return true
  }

  let result: Awaited<ReturnType<typeof extractDocument>>
  try {
    result = await extractDocument(job.type, await readJobOriginal(job), job.page_count)
  } catch (error) {
    const reason = error instanceof ExtractionError ? error.reason : "processor"
    if ((reason === "storage" || reason === "processor") && job.attempts < maxAttempts) {
      await getDatabase().query(
        `UPDATE index_jobs SET lease_token = NULL, run_after = now() + $3 * interval '1 second'
         WHERE document_id = $1 AND lease_token = $2`, [job.document_id, job.lease_token, 5 * job.attempts],
      )
    } else {
      await finishJob(job, undefined, reason)
    }
    return true
  }
  await finishJob(job, result)
  return true
}
