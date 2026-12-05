import assert from "node:assert/strict"
import test from "node:test"
import { bangkokDate, documentDeadlines, isDocumentDueDate, millisecondsUntilBangkokMidnight } from "../app/documents.ts"

test("due dates must be real calendar dates without a time or UTC offset", () => {
  assert.equal(isDocumentDueDate("2028-02-29"), true)
  for (const value of ["", "0000-01-01", "2027-02-29", "2026-04-31", "2026-13-01", "2026-2-01", "2026-12-05T00:00:00Z"]) {
    assert.equal(isDocumentDueDate(value), false, value)
  }
})

test("Bangkok midnight changes groups and includes the thirtieth day", () => {
  const prior = { dueOn: "2026-12-04" }
  const today = { dueOn: "2026-12-05" }
  const tomorrow = { dueOn: "2026-12-06" }
  const thirty = { dueOn: "2027-01-04" }
  const thirtyOne = { dueOn: "2027-01-05" }
  const documents = [thirtyOne, tomorrow, thirty, today, prior, {}]
  const beforeMidnight = new Date("2026-12-05T16:59:59.999Z")
  const afterMidnight = new Date("2026-12-05T17:00:00.000Z")

  assert.equal(bangkokDate(beforeMidnight), "2026-12-05")
  assert.equal(bangkokDate(afterMidnight), "2026-12-06")
  assert.equal(millisecondsUntilBangkokMidnight(beforeMidnight), 1)
  assert.equal(millisecondsUntilBangkokMidnight(afterMidnight), 86_400_000)

  const before = documentDeadlines(documents, bangkokDate(beforeMidnight))
  assert.deepEqual(before.overdue.map(({ entry }) => entry), [prior])
  assert.deepEqual(before.today.map(({ entry }) => entry), [today])
  assert.deepEqual(before.upcoming.map(({ entry, days }) => [entry, days]), [[tomorrow, 1], [thirty, 30]])

  const after = documentDeadlines(documents, bangkokDate(afterMidnight))
  assert.deepEqual(after.overdue.map(({ entry }) => entry), [prior, today])
  assert.deepEqual(after.today.map(({ entry }) => entry), [tomorrow])
  assert.deepEqual(after.upcoming.map(({ entry, days }) => [entry, days]), [[thirty, 29], [thirtyOne, 30]])
})

test("an archive without due dates has three empty groups", () => {
  assert.deepEqual(documentDeadlines([{}], "2026-12-05"), { overdue: [], today: [], upcoming: [] })
})
