import { CategoryManager } from "../../../components/admin/category-manager"
import { requireArchivePage } from "../../../lib/access"

export default async function CategoriesPage() {
  await requireArchivePage("admin")
  return <CategoryManager />
}
