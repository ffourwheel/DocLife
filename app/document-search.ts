import { isArchiveCategoryId, maxSearchQueryLength, type FileType } from "./documents"

export type SearchFilters = { q: string; category: string; type: FileType | "" }

export function readSearchFilters(params: { q?: unknown; category?: unknown; type?: unknown }): SearchFilters {
  return {
    q: typeof params.q === "string" ? params.q.slice(0, maxSearchQueryLength).trim() : "",
    category: typeof params.category === "string" && isArchiveCategoryId(params.category) ? params.category : "",
    type: params.type === "PDF" || params.type === "DOCX" ? params.type : "",
  }
}

export function searchParamsFor({ q, category, type }: SearchFilters) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (category) params.set("category", category)
  if (type) params.set("type", type)
  return params
}

const words = new Intl.Segmenter("th", { granularity: "word" })
const references = /[\p{L}\p{N}]+(?:[-/][\p{L}\p{N}]+)+/gu
const dashes = /[\u2010-\u2013\u2212]/gu
type Token = { value: string; start: number; end: number }

export function normalizeDisplayText(value: string) {
  // PDF and Word can encode Thai sara am as its two display components.
  return value.normalize("NFC").replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/gu, "$1\u0e33")
}

function normalizeSearchText(value: string) {
  return normalizeDisplayText(value).replace(/\u200b/g, " ").replace(dashes, "-")
}

export function normalizeSearchName(value: string) {
  return normalizeSearchText(value).replace(/\s+/gu, " ").trim().toLowerCase()
}

function referenceTokens(text: string): Token[] {
  return [...text.matchAll(references)].flatMap(({ 0: value, index }) =>
    /\p{N}/u.test(value) && value.length <= maxSearchQueryLength
      ? [{ value: value.toLowerCase(), start: index, end: index + value.length }]
      : [])
}

function wordTokens(text: string): Token[] {
  const tokens: Token[] = []
  for (const { isWordLike, segment, index } of words.segment(text)) {
    if (!isWordLike) continue
    // ICU groups some punctuation with numbers or abbreviations. Match their components as words too.
    for (const part of segment.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      if (part[0].length > maxSearchQueryLength) continue
      const start = index + part.index
      tokens.push({ value: part[0].toLowerCase(), start, end: start + part[0].length })
    }
  }
  return tokens
}

export function documentSearchTerms(text: string) {
  const normalized = normalizeSearchText(text)
  return [...new Set([...wordTokens(normalized), ...referenceTokens(normalized)].map(({ value }) => value))]
}

export function parseDocumentQuery(query: string) {
  const text = normalizeSearchText(query.slice(0, maxSearchQueryLength)).trim()
  const compounds = referenceTokens(text)
  const reference = compounds.find(({ start, end }) => start === 0 && end === text.length)?.value
  const tokens = wordTokens(text)
  const terms = reference ? tokens : [...compounds, ...tokens.filter(({ start, end }) =>
    !compounds.some((compound) => start >= compound.start && end <= compound.end))]
  return { terms: [...new Set(terms.map(({ value }) => value))], reference }
}

export function searchHighlights(text: string, query: string) {
  const { terms, reference } = parseDocumentQuery(query)
  if (!terms.length) return []
  const normalized = normalizeSearchText(text)
  const allReferences = referenceTokens(normalized)
  const exact = reference ? allReferences.filter((token) => token.value === reference) : []
  const candidates = exact.length ? exact : [...wordTokens(normalized), ...allReferences]
    .filter(({ value }) => terms.includes(value))
  const highlights: Token[] = []
  for (const token of candidates.sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = highlights.at(-1)
    if (last && token.start <= last.end) last.end = Math.max(last.end, token.end)
    else highlights.push(token)
  }
  return highlights
}

export function searchSnippet(text: string, query: string) {
  const display = normalizeDisplayText(text).replace(/\s+/gu, " ").trim()
  const first = searchHighlights(display, query)[0]
  const lower = Math.max(0, (first?.start ?? 0) - 65)
  const upper = (first?.end ?? 0) + 145
  const segments = words.segment(display)
  const start = segments.containing(lower)?.index ?? 0
  const last = segments.containing(upper)
  const end = last ? last.index + last.segment.length : display.length
  return (start > 0 ? "… " : "") + display.slice(start, end).trim() + (end < display.length ? " …" : "")
}
