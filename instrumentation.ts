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
}
