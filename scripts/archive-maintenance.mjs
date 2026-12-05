import { execFileSync } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { createReadStream } from "node:fs"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { PutObjectCommand } from "@aws-sdk/client-s3"
import { Client } from "pg"
import { documentMimeTypes, getObjectStorage, readOriginal, removeOriginal } from "../app/lib/object-storage.ts"

const formatVersion = 1
const maxFileBytes = 25 * 1024 * 1024
const timeout = 30_000
const noObject = (error) => error?.$metadata?.httpStatusCode === 404 && error.name !== "NoSuchBucket"
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
const isHash = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
const fileForKey = (directory, key) => join(directory, "objects", sha256(key))

async function hashFile(path) {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest("hex")
}

async function archiveObjects(database) {
  const { rows } = await database.query(`SELECT object_key AS key, type, size FROM public.archive_documents
    WHERE ready_at IS NOT NULL ORDER BY object_key COLLATE "C"`)
  return rows
}

async function getBytes(key, size) {
  const signal = AbortSignal.timeout(timeout)
  const object = await readOriginal(key, undefined, signal)
  if (!object.Body) throw new Error(`Original is missing its body: ${key}`)
  const reader = object.Body.transformToWebStream().getReader()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener("abort", cancel, { once: true })
  try {
    if (object.ContentLength !== size) throw new Error(`Original length does not match: ${key}`)
    const bytes = Buffer.alloc(size)
    let offset = 0
    signal.throwIfAborted()
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (offset + value.byteLength > size) throw new Error(`Original exceeded expected length: ${key}`)
      bytes.set(value, offset)
      offset += value.byteLength
    }
    signal.throwIfAborted()
    if (offset !== size) throw new Error(`Incomplete original: ${key}`)
    return bytes
  } finally {
    signal.removeEventListener("abort", cancel)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function putNewObject(key, bytes, contentType) {
  const { client, bucket } = getObjectStorage()
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: key, Body: bytes, ContentType: contentType, IfNoneMatch: "*",
  }), { abortSignal: AbortSignal.timeout(timeout) })
}

async function backup(database, directory) {
  const dump = join(directory, "database.dump")
  const objects = []
  await mkdir(directory)
  await mkdir(join(directory, "objects"))
  await database.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
  try {
    const { rows: [{ snapshot }] } = await database.query("SELECT pg_export_snapshot() AS snapshot")
    const entries = await archiveObjects(database)
    execFileSync("pg_dump", ["--no-password", "--format=custom", "--no-owner", "--no-privileges", `--snapshot=${snapshot}`, `--file=${dump}`], { stdio: "inherit" })
    for (const entry of entries) {
      const bytes = await getBytes(entry.key, entry.size)
      await writeFile(fileForKey(directory, entry.key), bytes, { flag: "wx" })
      objects.push({ ...entry, sha256: sha256(bytes) })
    }
  } finally {
    await database.query("ROLLBACK")
  }
  const manifest = { formatVersion, databaseSha256: await hashFile(dump), objects }
  const tempManifest = join(directory, "manifest.json.tmp")
  await writeFile(tempManifest, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" })
  await rename(tempManifest, join(directory, "manifest.json"))
  console.log(`Backup complete: ${objects.length} originals in ${directory}`)
}

async function verifiedBackup(directory) {
  const dump = join(directory, "database.dump")
  const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"))
  if (manifest?.formatVersion !== formatVersion || !isHash(manifest.databaseSha256) || !Array.isArray(manifest.objects)) {
    throw new Error("Invalid backup manifest")
  }
  if (await hashFile(dump) !== manifest.databaseSha256) throw new Error("Database dump failed its SHA-256 check")
  const keys = new Set()
  for (const entry of manifest.objects) {
    if (typeof entry?.key !== "string" || !entry.key || keys.has(entry.key) ||
        !Object.hasOwn(documentMimeTypes, entry.type) || !isHash(entry.sha256) ||
        !Number.isInteger(entry.size) || entry.size <= 0 || entry.size > maxFileBytes) {
      throw new Error("Invalid original entry in backup manifest")
    }
    keys.add(entry.key)
    const bytes = await readFile(fileForKey(directory, entry.key))
    if (bytes.length !== entry.size || sha256(bytes) !== entry.sha256) throw new Error(`Backup original failed verification: ${entry.key}`)
  }
  return { dump, objects: manifest.objects }
}

async function restore(database, directory) {
  const { rowCount } = await database.query(`SELECT 1 FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname NOT IN ('public', 'information_schema')
    UNION ALL SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
    UNION ALL SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
    UNION ALL SELECT 1 FROM pg_extension WHERE extname <> 'plpgsql' LIMIT 1`)
  if (rowCount) throw new Error("Restore requires a fresh, empty PostgreSQL database")
  const { dump, objects } = await verifiedBackup(directory)
  for (const { key, size, type, sha256: hash } of objects) {
    let existing = await getBytes(key, size).catch((error) => {
      if (!noObject(error)) throw error
    })
    if (!existing) {
      const bytes = await readFile(fileForKey(directory, key))
      if (bytes.length !== size || sha256(bytes) !== hash) throw new Error(`Backup original changed during restore: ${key}`)
      await putNewObject(key, bytes, documentMimeTypes[type])
      existing = await getBytes(key, size)
    }
    if (sha256(existing) !== hash) throw new Error(`Destination original differs from the backup: ${key}`)
  }
  execFileSync("pg_restore", ["--no-password", "--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges", `--dbname=${process.env.PGDATABASE}`, dump], { stdio: "inherit" })
  console.log(`Restore complete: ${objects.length} originals verified. Start DocLife and check search and previews.`)
}

async function probe(expectedBucket) {
  const { endpoint, bucket } = getObjectStorage()
  if (endpoint.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname) || bucket !== expectedBucket) {
    throw new Error("Configure a remote test bucket and pass its exact R2_BUCKET name")
  }
  const key = `doclife-checks/${randomUUID()}.txt`
  const bytes = Buffer.from("DocLife synthetic R2 acceptance file\n")
  console.log(`Testing bucket ${bucket} with ${key}`)
  let shouldCleanUp = true
  try {
    await putNewObject(key, bytes, "text/plain")
    if (!(await getBytes(key, bytes.length)).equals(bytes)) throw new Error("Read-back did not match test payload")
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 412) shouldCleanUp = false
    throw error
  } finally {
    if (shouldCleanUp) await removeOriginal(key)
  }
  const outcome = await getBytes(key, bytes.length).catch((error) => {
    if (!noObject(error)) throw error
  })
  if (outcome) throw new Error("Test object is still readable after delete")
  console.log("PASS: remote write, byte-for-byte read, delete and missing-object check")
}

async function main() {
  const [action, target, extra] = process.argv.slice(2)
  if (!target || extra !== undefined || !["backup", "restore", "probe"].includes(action)) {
    throw new Error("Usage: npm run archive -- <backup|restore> <directory>, or npm run archive -- probe <test-bucket>")
  }
  if (action === "probe") return probe(target)
  for (const key of ["PGHOST", "PGPORT", "PGUSER", "PGDATABASE"]) {
    if (!process.env[key]) throw new Error(`Set ${key} in .env.archive or in your environment`)
  }
  getObjectStorage()
  const database = new Client({ connectionTimeoutMillis: 5000 })
  try {
    await database.connect()
    // Block another maintenance command targeting the same database until this session ends.
    const { rows: [{ locked }] } = await database.query("SELECT pg_try_advisory_lock(638571704) AS locked")
    if (!locked) throw new Error("Archive maintenance is already running for this database")
    await (action === "backup" ? backup : restore)(database, resolve(target))
  } finally {
    await database.end()
  }
}

main().catch((error) => {
  console.error(`DocLife archive maintenance: ${error.message}`)
  process.exitCode = 1
})
