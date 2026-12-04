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
}
