import { Fragment } from "react"
import { normalizeDisplayText, searchHighlights } from "../document-search"

export function SearchHighlight({ text, query }: { text: string; query: string }) {
  const display = normalizeDisplayText(text)
  let cursor = 0
  const parts = searchHighlights(display, query).map(({ start, end }) => {
    const part = <Fragment key={start}>{display.slice(cursor, start)}<mark>{display.slice(start, end)}</mark></Fragment>
    cursor = end
    return part
  })
  return <>{parts}{display.slice(cursor)}</>
}
