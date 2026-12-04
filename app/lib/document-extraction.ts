import { execFile } from "node:child_process"
import type { DocumentLocation, FileType, IndexError, IndexStatus } from "../documents"
import { readDocx, wordNamespaces } from "./document-upload"

const maxExtractedCharacters = 2_000_000
const maxExtractedBlocks = 20_000
const maxBlockCharacters = 120_000

export class ExtractionError extends Error {
  constructor(readonly reason: IndexError) {
    super(reason)
  }
}

function readableText(value: string) {
  const text = value.normalize("NFC").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim()
  return /[\p{L}\p{N}]/u.test(text) ? text : ""
}

function pdfText(bytes: Buffer) {
  return new Promise<string>((resolve, reject) => {
    // Poppler's default form feeds retain page positions even for image-only pages.
    const child = execFile("pdftotext", ["-layout", "-enc", "UTF-8", "-eol", "unix", "-", "-"], {
      timeout: 30_000,
      maxBuffer: 12 * 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, LC_ALL: "C" },
    }, (error, output) => {
      if (!error) { resolve(output); return }
      const code = error.code
      if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" || error.killed) reject(new ExtractionError("limit"))
      else if (typeof code === "string") reject(new ExtractionError("processor"))
      else reject(new ExtractionError("unreadable"))
    })
    child.stdin?.on("error", () => { /* The process callback reports parsing failures. */ })
    child.stdin?.end(bytes)
  })
}

async function readDocxLocations(bytes: Buffer, add: (location: Omit<DocumentLocation, "position">) => void) {
  let depth = 0
  let bodyDepth = 0
  let textDepth = 0
  let tableDepth = 0
  let tableCount = 0
  let rowCount = 0
  let paragraphCount = 0
  let headingCount = 0
  let heading: string | undefined
  let paragraph: { depth: number; text: string; heading: boolean } | undefined
  let row: string[] | undefined
  let cell: string[] | undefined

  await readDocx(bytes, {
    open({ uri, local, attributes }) {
      depth++
      if (!wordNamespaces.has(uri)) return
      if (local === "body" && depth === 2) bodyDepth = depth
      if (!bodyDepth) return

      if (local === "tbl") {
        tableDepth++
        if (tableDepth === 1) { tableCount++; rowCount = 0 }
      }
      if (local === "tr" && tableDepth === 1) { rowCount++; row = [] }
      if (local === "tc" && tableDepth === 1 && row) cell = []
      if (local === "p" && !paragraph) paragraph = { depth, text: "", heading: false }
      if (!paragraph) return
      if (local === "t") textDepth = depth
      if (local === "tab") paragraph.text += "\t"
      if (local === "br" || local === "cr") paragraph.text += "\n"
      if (local === "noBreakHyphen") paragraph.text += "-"
      if (local === "pStyle" || local === "outlineLvl") {
        const value = Object.values(attributes).find((attribute) => attribute.local === "val" && wordNamespaces.has(attribute.uri))?.value ?? ""
        paragraph.heading ||= local === "pStyle" ? /^heading[1-9]$/i.test(value) : /^[0-8]$/.test(value)
      }
    },
    close({ uri, local }) {
      const closingDepth = depth--
      if (!bodyDepth || !wordNamespaces.has(uri)) return
      if (textDepth === closingDepth) textDepth = 0
      if (paragraph?.depth === closingDepth) {
        const text = readableText(paragraph.text)
        if (cell) { if (text) cell.push(text) }
        else if (paragraph.heading && text) {
          heading = text.slice(0, 300)
          add({ label: `หัวข้อ ${++headingCount}`, text })
        } else if (!tableDepth) {
          paragraphCount++
          if (text) add({ label: `ย่อหน้า ${paragraphCount}`, heading, text })
        }
        paragraph = undefined
      }
      if (local === "tc" && tableDepth === 1 && row && cell) {
        row.push(cell.join("\n")); cell = undefined
      }
      if (local === "tr" && tableDepth === 1 && row) {
        if (row.some(Boolean)) add({ label: `ตาราง ${tableCount} · แถว ${rowCount}`, heading, text: row.join(" | ") })
        row = undefined
      }
      if (local === "tbl") tableDepth--
      if (bodyDepth === closingDepth) bodyDepth = 0
    },
    text(value) {
      if (textDepth && paragraph) paragraph.text += value
    },
  })
}

export async function extractDocument(type: FileType, bytes: Buffer, pageCount: number | null) {
  const locations: DocumentLocation[] = []
  let characters = 0
  let unreadablePages = 0
  function add(location: Omit<DocumentLocation, "position">, position = locations.length + 1) {
    characters += location.text.length
    if (characters > maxExtractedCharacters || location.text.length > maxBlockCharacters || locations.length >= maxExtractedBlocks) {
      throw new ExtractionError("limit")
    }
    locations.push({ ...location, position })
  }

  try {
    if (type === "PDF") {
      const pages = (await pdfText(bytes)).split("\f")
      if (pages.at(-1) === "" && pages.length === (pageCount ?? 0) + 1) pages.pop()
      if (pages.length !== pageCount) throw new ExtractionError("unreadable")
      pages.forEach((page, index) => {
        const text = readableText(page)
        if (text) add({ text, label: `หน้า ${index + 1}` }, index + 1)
        else unreadablePages++
      })
    } else {
      await readDocxLocations(bytes, add)
    }
  } catch (error) {
    throw error instanceof ExtractionError ? error : new ExtractionError("unreadable")
  }

  const status: IndexStatus = !locations.length ? "name-only" : unreadablePages ? "partial" : "indexed"
  return { locations, status, unreadablePages }
}
