import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import type { FileType } from "../documents"

export const documentMimeTypes: Record<FileType, string> = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

let storage: ReturnType<typeof createObjectStorage> | undefined
const localR2Endpoint = "http://127.0.0.1:8787/cdn-cgi/local/r2/s3"

function createObjectStorage() {
  const { R2_ACCOUNT_ID, R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env
  if (!R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error("Set R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY")
  }
  const override = R2_ENDPOINT?.trim()
  const accountId = R2_ACCOUNT_ID?.trim()
  if (!override && accountId && !/^[a-f0-9]{32}$/i.test(accountId)) {
    throw new Error("R2_ACCOUNT_ID must be a 32-character Cloudflare account ID")
  }
  const endpoint = new URL(override || (accountId ? "https://" + accountId + ".r2.cloudflarestorage.com" : localR2Endpoint))
  const isLocalHttp = endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)
  if (endpoint.protocol !== "https:" && !isLocalHttp) {
    throw new Error("Use HTTPS for remote R2 storage")
  }
  const client = new S3Client({
    endpoint: endpoint.href,
    region: "auto",
    forcePathStyle: true,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 2,
  })
  return { client, bucket: R2_BUCKET, endpoint }
}

export function getObjectStorage() {
  return storage ??= createObjectStorage()
}

export async function storeOriginal(key: string, type: FileType, bytes: Buffer) {
  const { client, bucket } = getObjectStorage()
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: key, ContentType: documentMimeTypes[type], Body: bytes,
  }), { abortSignal: AbortSignal.timeout(30_000) })
}

export async function readOriginal(key: string, range: string | undefined, signal: AbortSignal) {
  const { client, bucket } = getObjectStorage()
  return client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: range }), {
    abortSignal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  })
}

export async function removeOriginal(key: string) {
  const { client, bucket } = getObjectStorage()
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(8_000) })
}
