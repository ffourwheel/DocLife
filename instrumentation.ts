let indexWorkerStarted = false

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return

  const { cleanDeletedDocuments } = await import("./app/lib/archive-documents")
  async function retryDeletions() {
    try {
      await cleanDeletedDocuments()
    } catch (error) {
      console.error("DocLife could not check pending document deletions", error)
    } finally {
      setTimeout(retryDeletions, 15_000).unref()
    }
  }
  setTimeout(retryDeletions, 15_000).unref()

  const { processDocumentIndexJob } = await import("./app/lib/document-index-worker")
  if (indexWorkerStarted) return
  indexWorkerStarted = true
  async function processIndexQueue() {
    let delay = 2_000
    try {
      if (await processDocumentIndexJob()) delay = 100
    } catch (error) {
      console.error("DocLife could not process the document index queue", error)
      delay = 10_000
    } finally {
      setTimeout(processIndexQueue, delay).unref()
    }
  }
  setTimeout(processIndexQueue, 2_000).unref()

  if (!process.env.DOCLIFE_EMBEDDINGS_URL) return
  const { processDocumentEmbeddingBatch } = await import("./app/lib/document-embedding-worker")
  async function processEmbeddingQueue() {
    let delay = 10_000
    try {
      const outcome = await processDocumentEmbeddingBatch()
      if (outcome === "indexed") delay = 250
      if (outcome === "idle") delay = 2_000
    } catch (error) {
      console.error("DocLife could not index semantic passages", error)
    } finally {
      setTimeout(processEmbeddingQueue, delay).unref()
    }
  }
  setTimeout(processEmbeddingQueue, 2_000).unref()
}
