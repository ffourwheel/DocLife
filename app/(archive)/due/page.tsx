import { DueDates } from "../../components/due-dates"
import { requireArchivePage } from "../../lib/access"

export default async function DuePage() {
  await requireArchivePage()
  return <DueDates />
}
