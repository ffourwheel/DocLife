const dimensions = 384
export const embeddingModel = "multilingual-e5-small-q8-v1"

export async function localEmbeddings(kind: "query" | "passage", texts: string[], signal?: AbortSignal) {
  const url = process.env.DOCLIFE_EMBEDDINGS_URL
  if (!url) return undefined
  const timeout = AbortSignal.timeout(kind === "query" ? 1_300 : 5_000)
  try {
    const response = await fetch(new URL("/embed", url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, texts }),
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!response.ok) return undefined
    const { model, vectors } = await response.json()
    if (model !== embeddingModel || !Array.isArray(vectors) || vectors.length !== texts.length ||
      !vectors.every((vector) => Array.isArray(vector) && vector.length === dimensions &&
        vector.every(Number.isFinite) && vector.some((component) => component !== 0))) return undefined
    return vectors.map((vector) => JSON.stringify(vector))
  } catch {
    return undefined
  }
}
