import { execFile } from "node:child_process"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream as NodeReadableStream } from "node:stream/web"
import busboy from "busboy"
import { SaxesParser, type SaxesTagNS } from "saxes"
import { fromBuffer, type Entry, type ZipFile } from "yauzl"
import { isArchiveCategoryId, isDocumentId, isDocumentTitle, maxDocumentBytes, maxPdfPages, uncategorizedCategoryId } from "../documents"

const maxRequestBytes = maxDocumentBytes + 64 * 1024
const maxXmlBytes = 32 * 1024 * 1024
const officeDocumentRelationship = new Set([
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
  "http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument",
])
export const wordNamespaces = new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
])
const relationshipNamespace = "http://schemas.openxmlformats.org/package/2006/relationships"
const contentTypesNamespace = "http://schemas.openxmlformats.org/package/2006/content-types"
const wordDocumentContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
const fileSizeError = "ไฟล์ต้องมีขนาดมากกว่า 0 และไม่เกิน 25 MB"
const invalidForm = "ตรวจสอบข้อมูลและเลือกไฟล์ PDF หรือ DOCX หนึ่งไฟล์"

export class UploadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function readMultipart(request: Request) {
  const type = request.headers.get("content-type")
  if (!type || !/^multipart\/form-data(?:\s*;|$)/i.test(type)) throw new UploadError(invalidForm, 415)
  if (!request.body) throw new UploadError(invalidForm, 400)
  if (Number(request.headers.get("content-length")) > maxRequestBytes) throw new UploadError(fileSizeError, 413)

  const fields = new Map<string, string>()
  const chunks: Buffer[] = []
  let filename = ""
  let formError: UploadError | undefined
  let requestBytes = 0
  const byteLimit = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      requestBytes += chunk.byteLength
      if (requestBytes > maxRequestBytes) callback(new UploadError(fileSizeError, 413))
      else callback(null, chunk)
    },
  })

  try {
    const parser = busboy({
      headers: { "content-type": type },
      defParamCharset: "utf8",
      limits: { files: 1, fields: 5, fieldSize: 2048, fileSize: maxDocumentBytes + 1 },
    })
    parser.on("field", (name, value, { nameTruncated, valueTruncated }) => {
      if (fields.has(name) || nameTruncated || valueTruncated) formError ??= new UploadError(invalidForm, 400)
      fields.set(name, value)
    })
    parser.on("file", (name, stream, info) => {
      if (name !== "file") formError ??= new UploadError(invalidForm, 400)
      filename = info.filename
      stream.on("limit", () => { formError = new UploadError(fileSizeError, 413) })
      stream.on("error", () => { formError ??= new UploadError(invalidForm, 400) })
      stream.on("data", (chunk: Buffer) => { chunks.push(chunk) })
    })
    const tooManyParts = () => { formError ??= new UploadError(invalidForm, 400) }
    parser.on("filesLimit", tooManyParts)
    parser.on("fieldsLimit", tooManyParts)
    await pipeline(Readable.fromWeb(request.body as NodeReadableStream<Uint8Array>), byteLimit, parser, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
    })
  } catch (error) {
    if (error instanceof UploadError) throw error
    throw formError ?? new UploadError(invalidForm, 400)
  }

  if (formError) throw formError
  return { fields, filename, bytes: Buffer.concat(chunks) }
}

function pdfPageCount(bytes: Buffer) {
  if (!/^%PDF-(?:1\.[0-7]|2\.0)\b/.test(bytes.subarray(0, 12).toString("ascii"))) {
    throw new UploadError("เนื้อหาไฟล์ไม่ใช่ PDF", 422)
  }

  return new Promise<number>((resolve, reject) => {
    const child = execFile("pdfinfo", ["-f", "1", "-l", String(maxPdfPages + 1), "-box", "-"], {
      env: { ...process.env, LC_ALL: "C" },
      timeout: 10_000,
      maxBuffer: 256 * 1024,
      windowsHide: true,
    }, (error, stdout, stderr) => {
      if (error?.code === "ENOENT" || error?.code === "EACCES") { reject(error); return }
      const count = Number(stdout.match(/^Pages:\s*(\d+)$/m)?.[1])
      const pageSizes = [...stdout.matchAll(/^Page\s+(\d+)\s+size:/gm)]
      if (error || /Syntax Error:/i.test(stderr) || !Number.isSafeInteger(count) || count < 1) {
        reject(new UploadError("เปิด PDF ไม่ได้ กรุณาตรวจสอบว่าไฟล์อ่านได้และเปิดได้โดยไม่ต้องใส่รหัสผ่าน", 422))
      } else if (count > maxPdfPages) {
        reject(new UploadError("PDF ต้องมีไม่เกิน 100 หน้า", 422))
      } else if (pageSizes.length !== count) {
        reject(new UploadError("ตรวจสอบจำนวนหน้าของ PDF ไม่ได้", 422))
      } else {
        resolve(count)
      }
    })
    child.stdin?.on("error", () => { /* pdfinfo reports parsing failures through its exit status. */ })
    child.stdin?.end(bytes)
  })
}

function openZip(bytes: Buffer) {
  return new Promise<ZipFile>((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true, autoClose: false }, (error, zip) => error ? reject(error) : resolve(zip))
  })
}

function zipEntries(zip: ZipFile) {
  return new Promise<Map<string, Entry>>((resolve, reject) => {
    const entries = new Map<string, Entry>()
    zip.once("error", reject)
    zip.on("entry", (entry: Entry) => {
      if (entries.has(entry.fileName) || entries.size >= 10_000) {
        reject(new Error("Duplicate or excessive ZIP entries"))
        return
      }
      entries.set(entry.fileName, entry)
      zip.readEntry()
    })
    zip.once("end", () => resolve(entries))
    zip.readEntry()
  })
}

async function parseXml(zip: ZipFile, entry: Entry | undefined, parser: SaxesParser<{ xmlns: true }>, limit: number) {
  if (!entry || entry.uncompressedSize > limit) throw new Error("Missing or oversized DOCX part")
  const stream = await new Promise<Readable>((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => error ? reject(error) : resolve(stream))
  })
  parser.on("doctype", () => { throw new Error("Unexpected DOCX doctype") })
  let size = 0
  // XML parts in OOXML may use UTF-8 or UTF-16. Detect the latter from its BOM or initial bytes.
  let decoder: TextDecoder | undefined
  let initial = Buffer.alloc(0)
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > limit) throw new Error("Oversized DOCX part")
    if (!decoder) {
      initial = Buffer.concat([initial, chunk])
      if (initial.length < 4) continue
      const encoding = initial[0] === 0xfe && initial[1] === 0xff || initial[0] === 0 && initial[1] === 0x3c
        ? "utf-16be"
        : initial[0] === 0xff && initial[1] === 0xfe || initial[0] === 0x3c && initial[1] === 0
          ? "utf-16le" : "utf-8"
      decoder = new TextDecoder(encoding, { fatal: true })
      parser.write(decoder.decode(initial, { stream: true }))
    } else {
      parser.write(decoder.decode(chunk, { stream: true }))
    }
  }
  if (!decoder) throw new Error("Empty DOCX part")
  parser.write(decoder.decode()).close()
}

export async function readDocx(bytes: Buffer, handlers?: {
  open: (tag: SaxesTagNS) => void
  close: (tag: SaxesTagNS) => void
  text: (value: string) => void
}) {
  const zip = await openZip(bytes)
  try {
    const entries = await zipEntries(zip)
    const relationships = new SaxesParser({ xmlns: true })
    let documentPart: string | undefined
    let foundRelationships = false
    relationships.on("opentag", ({ uri, local, attributes }) => {
      if (!foundRelationships) {
        if (uri !== relationshipNamespace || local !== "Relationships") throw new Error("Invalid DOCX relationship part")
        foundRelationships = true
      }
      if (uri !== relationshipNamespace || local !== "Relationship" ||
          !officeDocumentRelationship.has(attributes.Type?.value) || attributes.TargetMode?.value === "External") return
      if (documentPart || !attributes.Target?.value) throw new Error("Invalid DOCX relationship")
      documentPart = decodeURIComponent(attributes.Target.value).replace(/^\//, "")
    })
    await parseXml(zip, entries.get("_rels/.rels"), relationships, 1024 * 1024)

    const contentTypes = new SaxesParser({ xmlns: true })
    let isWordDocument = false
    let foundContentTypes = false
    contentTypes.on("opentag", ({ uri, local, attributes }) => {
      if (!foundContentTypes) {
        if (uri !== contentTypesNamespace || local !== "Types") throw new Error("Invalid DOCX content types part")
        foundContentTypes = true
      }
      if (uri === contentTypesNamespace && local === "Override" &&
          decodeURIComponent(attributes.PartName?.value ?? "") === "/" + documentPart &&
          attributes.ContentType?.value === wordDocumentContentType) {
        isWordDocument = true
      }
    })
    await parseXml(zip, entries.get("[Content_Types].xml"), contentTypes, 1024 * 1024)
    if (!documentPart || !isWordDocument) throw new Error("Missing DOCX document part")

    const word = new SaxesParser({ xmlns: true })
    let isDocumentRoot = false
    word.on("opentag", (tag) => {
      const { uri, local } = tag
      if (!isDocumentRoot) {
        if (local !== "document" || !wordNamespaces.has(uri)) throw new Error("Invalid DOCX root")
        isDocumentRoot = true
      }
      handlers?.open(tag)
    })
    if (handlers) {
      word.on("closetag", handlers.close)
      word.on("text", handlers.text)
      word.on("cdata", handlers.text)
    }
    await parseXml(zip, entries.get(documentPart), word, maxXmlBytes)
  } finally {
    zip.close()
  }
}

export async function readDocumentUpload(request: Request) {
  const { fields, filename: multipartFilename, bytes } = await readMultipart(request)
  if (!bytes.length || bytes.length > maxDocumentBytes) throw new UploadError(fileSizeError, 413)
  const filename = fields.get("filename") ?? multipartFilename
  const extension = filename.match(/\.(pdf|docx)$/i)?.[1]?.toLowerCase()
  if (!extension || filename.length > 255 || /[\\/\x00-\x1f\x7f]/.test(filename)) {
    throw new UploadError("เลือกไฟล์ PDF หรือ DOCX ที่มีชื่อไฟล์ถูกต้อง", 422)
  }

  const id = fields.get("id") ?? ""
  const title = fields.get("title")?.trim() ?? ""
  const category = fields.get("category") ?? uncategorizedCategoryId
  const dueOn = fields.get("dueOn") || null
  if (!isDocumentId(id) || !isDocumentTitle(title) || !isArchiveCategoryId(category)) {
    throw new UploadError("ตรวจสอบชื่อและหมวดหมู่เอกสาร", 422)
  }
  if (dueOn && (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(dueOn) || !Number.isFinite(Date.parse(dueOn)) ||
      new Date(dueOn).toISOString().slice(0, 10) !== dueOn)) {
    throw new UploadError("เลือกวันครบกำหนดที่ถูกต้อง", 422)
  }

  if (extension === "pdf") {
    return { id, title, category, dueOn, filename, bytes, type: "PDF" as const, pageCount: await pdfPageCount(bytes) }
  }
  try {
    await readDocx(bytes)
  } catch {
    throw new UploadError("เนื้อหาไฟล์ไม่ใช่ DOCX ที่อ่านได้ หรือส่วนประกอบเอกสารมีขนาดเกินกำหนด", 422)
  }
  return { id, title, category, dueOn, filename, bytes, type: "DOCX" as const, pageCount: null }
}
