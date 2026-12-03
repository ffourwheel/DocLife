import { randomUUID } from "node:crypto"
import { uncategorizedCategoryId, type ArchiveCategory } from "../documents"
import { getDatabase } from "./auth"

export async function listArchiveCategories() {
  const { rows } = await getDatabase().query<ArchiveCategory>(
    "SELECT id, label FROM archive_categories ORDER BY (id = $1), display_order",
    [uncategorizedCategoryId],
  )
  return rows
}

export async function createArchiveCategory(label: string) {
  const { rows } = await getDatabase().query<ArchiveCategory>(
    "INSERT INTO archive_categories (id, label) VALUES ($1, $2) RETURNING id, label",
    [randomUUID(), label],
  )
  return rows[0]
}

export async function renameArchiveCategory(id: string, label: string) {
  const { rows } = await getDatabase().query<ArchiveCategory>(
    "UPDATE archive_categories SET label = $2 WHERE id = $1 AND id <> $3 RETURNING id, label",
    [id, label, uncategorizedCategoryId],
  )
  return rows[0]
}

export async function removeArchiveCategory(id: string) {
  const { rowCount } = await getDatabase().query(
    "DELETE FROM archive_categories WHERE id = $1 AND id <> $2",
    [id, uncategorizedCategoryId],
  )
  return rowCount === 1
}
