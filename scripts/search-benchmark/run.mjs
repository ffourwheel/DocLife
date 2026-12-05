import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { registerHooks } from "node:module"
import { availableParallelism, cpus, tmpdir, totalmem } from "node:os"
import { extname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Match Next.js resolution of extensionless application imports while running the same source in Node.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.includes("/app/")) {
      return nextResolve(specifier + ".ts", context)
    }
    return nextResolve(specifier, context)
  },
})

const { getDatabase } = await import("../../app/lib/auth.ts")
const { searchArchiveDocuments } = await import("../../app/lib/archive-documents.ts")
const { documentSearchTerms } = await import("../../app/document-search.ts")
const { extractDocument } = await import("../../app/lib/document-extraction.ts")
const { processDocumentEmbeddingBatch } = await import("../../app/lib/document-embedding-worker.ts")
const { embeddingModel } = await import("../../app/lib/local-embeddings.ts")
const corpus = JSON.parse(await readFile(new URL("corpus.json", import.meta.url), "utf8"))
const database = getDatabase()
const user = { id: randomUUID(), name: "Search benchmark", email: "runner@benchmark.invalid" }
let createdUser = false
const fixtureIds = new Map()
const keywordOnly = process.argv.includes("--keyword-only")
const repeats = 3
const modeNames = keywordOnly ? ["keyword"] : ["keyword", "semantic", "hybrid"]
const pct = (value) => Math.round(value * 1000) / 10

async function seed(directory) {
  const { rows: [row] } = await database.query("SELECT current_database() AS name")
  assert.equal(row.name, "doclife_search_benchmark", "Use a dedicated database named doclife_search_benchmark")
  const { rowCount } = await database.query("SELECT 1 FROM archive_documents LIMIT 1")
  assert.equal(rowCount, 0, "Start with an empty archive in the benchmark database")
  await database.query(`INSERT INTO "user" (id,name,email,"emailVerified","createdAt","updatedAt")
    VALUES ($1,$2,$3,true,now(),now())`, [user.id, user.name, user.email])
  createdUser = true
  await database.query("INSERT INTO memberships (email,user_id,role,status) VALUES ($1,$2,'member','active')", [user.email, user.id])
  for (const [code, title, category] of corpus.documents) {
    const pdf = code.startsWith("EN") && Number(code.slice(-3)) % 2 === 1
    const type = pdf ? "PDF" : "DOCX"
    const filename = code + (pdf ? ".pdf" : ".docx")
    const bytes = await readFile(join(directory, filename))
    const pageCount = pdf ? 1 : null
    const id = randomUUID()
    const extraction = await extractDocument(type, bytes, pageCount)
    assert.equal(extraction.status, "indexed", filename)
    await database.query(`INSERT INTO archive_documents
      (id,object_key,fingerprint,title,filename,type,category,size,page_count,uploader_id,uploader_name,ready_at,index_status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now(),'indexed')`,
    [id, "benchmark/" + id, code, title, filename, type, category, bytes.length, pageCount, user.id, user.name])
    fixtureIds.set(code, id)
    for (const { position, label, heading, text } of extraction.locations) {
      await database.query(`INSERT INTO archive_document_locations(document_id,position,label,heading,text,terms)
        VALUES ($1,$2,$3,$4,$5,$6)`, [id, position, label, heading, text, documentSearchTerms(text)])
    }
  }
}

async function verifySearch() {
  const filter = await searchArchiveDocuments(user, "member", "ค่าซ่อมแอร์รถ", "car", "DOCX")
  assert.equal(filter.semanticAvailable, true)
  const compressor = filter.results.find(({ id }) => id === fixtureIds.get("TH-001"))
  assert.ok(compressor?.location && compressor.matchText.includes("เปลี่ยนคอมเพรสเซอร์เครื่องปรับอากาศ"))
  assert.ok(filter.results.every(({ category, type }) => category === "car" && type === "DOCX"))
  assert.equal(new Set(filter.results.map(({ id }) => id)).size, filter.results.length)
  const pdf = await searchArchiveDocuments(user, "member", "cost to fix the cooling in my car", "car", "PDF")
  assert.ok(pdf.results.find(({ id }) => id === fixtureIds.get("EN-001"))?.location?.position === 1)
  const exact = await searchArchiveDocuments(user, "member", "TH-001", "", "")
  assert.equal(exact.results[0]?.id, fixtureIds.get("TH-001"))

  await database.query("UPDATE memberships SET status = 'revoked' WHERE user_id = $1", [user.id])
  try {
    const revoked = await searchArchiveDocuments(user, "member", "TH-001", "", "")
    assert.deepEqual(revoked.results, [])
  } finally {
    await database.query("UPDATE memberships SET status = 'active' WHERE user_id = $1", [user.id])
  }
  const url = process.env.DOCLIFE_EMBEDDINGS_URL
  delete process.env.DOCLIFE_EMBEDDINGS_URL
  try {
    const fallback = await searchArchiveDocuments(user, "member", "TH-001", "", "")
    assert.equal(fallback.semanticAvailable, false)
    assert.equal(fallback.results[0]?.id, fixtureIds.get("TH-001"))
  } finally {
    process.env.DOCLIFE_EMBEDDINGS_URL = url
  }
}

function summarize(samples) {
  const elapsed = samples.flatMap(({ elapsed }) => elapsed).sort((a, b) => a - b)
  const proportion = (read) => pct(samples.reduce((sum, sample) => sum + read(sample), 0) / samples.length)
  return {
    queries: samples.length,
    hit1: proportion(({ hits }) => Number(hits.includes(0))),
    hit5: proportion(({ hits }) => Number(hits.length > 0)),
    recall5: proportion(({ hits, relevant }) => hits.length / relevant),
    p95: Math.round(elapsed[Math.ceil(elapsed.length * 0.95) - 1]),
  }
}

async function benchmark() {
  const cases = [
    ...corpus.documents.map(([code, , , , query]) => [code, query, "meaning", /^(TH|EN)-00[23]$/.test(code) ? "tune" : "eval"]),
    ...corpus.extraQueries,
  ]
  assert.equal(cases.length, 48)
  let passed = !keywordOnly
  for (const mode of modeNames) {
    await searchArchiveDocuments(user, "member", "TH-001", "", "", { mode })
    const groups = new Map()
    for (const [code, query, kind, split, other] of cases) {
      const relevant = new Set((other ? [code, other] : [code]).map((id) => fixtureIds.get(id)))
      const elapsed = []
      let hits
      for (let attempt = 0; attempt < repeats; attempt++) {
        const start = performance.now()
        const search = await searchArchiveDocuments(user, "member", query, "", "", { mode })
        elapsed.push(performance.now() - start)
        assert.ok(search.semanticAvailable, "Embedding service became unavailable during measurement")
        const ranks = search.results.slice(0, 5).flatMap(({ id }, rank) => relevant.has(id) ? [rank] : [])
        if (hits) assert.deepEqual(ranks, hits, "Benchmark rankings changed between repeats")
        hits = ranks
      }
      const language = code.slice(0, 2)
      for (const group of [`${language} ${split} all`, `${language} ${split} ${kind}`]) {
        if (!groups.has(group)) groups.set(group, [])
        groups.get(group).push({ elapsed, hits, relevant: relevant.size })
      }
    }
    const metrics = Object.fromEntries([...groups].sort().map(([group, samples]) => [group, summarize(samples)]))
    console.log(mode)
    console.table(metrics)
    if (mode === "hybrid") {
      passed = ["TH", "EN"].every((language) => metrics[`${language} eval exact`].hit1 >= 95 &&
        metrics[`${language} eval meaning`].hit5 >= 80 && metrics[`${language} eval all`].p95 <= 2_000)
    }
  }
  console.log(keywordOnly ? "Keyword baseline measured. Semantic and Hybrid criteria remain unverified." : `Held-out gates: ${passed ? "PASS" : "FAIL"}`)
  if (!passed && !keywordOnly) process.exitCode = 1
}

const fixtures = await mkdtemp(join(tmpdir(), "doclife-search-"))
try {
  execFileSync(process.env.DOCLIFE_BENCHMARK_PYTHON || "python", [fileURLToPath(new URL("make-fixtures.py", import.meta.url)), fixtures])
  await seed(fixtures)
  if (!keywordOnly) {
    while (true) {
      const status = await processDocumentEmbeddingBatch()
      if (status === "idle") break
      assert.equal(status, "indexed", "Wait for the local model to become ready")
    }
    const { rows: [coverage] } = await database.query(`SELECT count(DISTINCT document_id)::integer AS indexed
      FROM archive_document_vectors WHERE model = $1`, [embeddingModel])
    assert.equal(coverage.indexed, corpus.documents.length)
    await verifySearch()
  }
  console.log({
    documents: corpus.documents.length, repeats, model: keywordOnly ? null : embeddingModel,
    state: keywordOnly ? "disabled" : "warm", cpu: cpus()[0]?.model, logicalCPUs: availableParallelism(),
    ramGiB: Math.round(totalmem() / 2 ** 30), node: process.version, platform: process.platform,
  })
  await benchmark()
} finally {
  try {
    if (fixtureIds.size) await database.query("DELETE FROM archive_documents WHERE id = ANY($1::uuid[])", [[...fixtureIds.values()]])
    if (createdUser) {
      await database.query("DELETE FROM memberships WHERE user_id = $1", [user.id])
      await database.query('DELETE FROM "user" WHERE id = $1', [user.id])
    }
  } finally {
    await database.end()
    await rm(fixtures, { recursive: true, force: true })
  }
}
