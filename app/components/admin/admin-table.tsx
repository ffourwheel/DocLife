import type { ReactNode } from "react"

export function AdminTable({ columns, children, empty }: { columns: string[]; children: ReactNode; empty: boolean }) {
  return (
    <div className="card table-wrap">
      <table className="archive-table admin-table">
        <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{empty ? <tr><td className="table-empty muted" colSpan={columns.length}>ไม่มีรายการที่ตรงกับตัวกรอง</td></tr> : children}</tbody>
      </table>
    </div>
  )
}
