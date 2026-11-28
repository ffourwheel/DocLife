import { MemberManager } from "../../../components/admin/member-manager"
import { requireArchivePage } from "../../../lib/access"
import { listMemberships } from "../../../lib/members"

export default async function MembersPage() {
  await requireArchivePage("admin")
  return <MemberManager members={await listMemberships()} />
}
