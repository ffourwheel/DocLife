import { inTransaction } from "./archive-documents"
import { embeddingModel, localEmbeddings } from "./local-embeddings"

export async function processDocumentEmbeddingBatch() {
  if (!process.env.DOCLIFE_EMBEDDINGS_URL) return "idle"
  return inTransaction(async (connection) => {
    const { rows: [location] } = await connection.query<{
      document_id: string; position: number; text: string; semantic_offset: number
    }>(`SELECT location.document_id, position, text, semantic_offset
        FROM archive_document_locations location
        JOIN archive_documents document ON document.id = location.document_id
        WHERE semantic_offset >= 0 AND document.ready_at IS NOT NULL
        ORDER BY location.document_id, position LIMIT 1 FOR UPDATE OF location SKIP LOCKED`)
    if (!location) return "idle"

    // Store the position of the original page or Word block even when it contains several overlapping passages.
    const characters = Array.from(location.text)
    const passages: { start_offset: number; passage: string }[] = []
    let offset = location.semantic_offset
    for (let part = 0; part < 4 && offset < characters.length; part++) {
      const end = Math.min(offset + 360, characters.length)
      const passage = characters.slice(offset, end).join("").trim()
      if (passage) passages.push({ start_offset: offset, passage })
      offset = end === characters.length ? end : offset + 290
    }
    if (passages.length) {
      const vectors = await localEmbeddings("passage", passages.map(({ passage }) => passage))
      if (!vectors) return "unavailable"
      const entries = passages.map((passage, index) => ({ ...passage, embedding: vectors[index] }))
      await connection.query(`INSERT INTO archive_document_vectors(document_id, position, start_offset, passage, model, embedding)
        SELECT $1, $2, start_offset, passage, $3, embedding::vector
        FROM jsonb_to_recordset($4::jsonb) AS input(start_offset integer, passage text, embedding text)
        ON CONFLICT (document_id, position, start_offset) DO UPDATE
        SET passage = EXCLUDED.passage, model = EXCLUDED.model, embedding = EXCLUDED.embedding`,
      [location.document_id, location.position, embeddingModel, JSON.stringify(entries)])
    }

    await connection.query(`UPDATE archive_document_locations SET semantic_offset = $3
      WHERE document_id = $1 AND position = $2`,
    [location.document_id, location.position, offset === characters.length ? -1 : offset])
    return "indexed"
  })
}
