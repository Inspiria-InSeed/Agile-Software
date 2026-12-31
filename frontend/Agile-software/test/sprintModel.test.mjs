import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sprintList, sprintReport, sprintUrl } from '../src/features/sprints/sprintModel.ts'

test('completed sprints appear only in history, most recent first', () => {
  const records = [
    { id: 'one', status: 'COMPLETED', completedAt: '2026-12-01' },
    { id: 'next', status: 'PLANNED' },
    { id: 'two', status: 'COMPLETED', completedAt: '2026-12-20' },
    { id: 'now', status: 'ACTIVE' },
  ]
  assert.deepEqual(sprintList(records, true).map(s => s.id), ['two', 'one'])
  assert.deepEqual(sprintList(records, false).map(s => s.id), ['now', 'next'])
})

test('historical task links keep the sprint and never open a live task', () => {
  const url = new URL(sprintUrl('a&b', 'closed', undefined, 'task1'), 'https://example.test')
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    project: 'a&b', tab: 'sprints', sprint: 'closed', issue: 'task1',
  })
})

test('closing scope includes carried tasks and can differ from the original commitment', () => {
  const data = sprintReport({ committedPoints: 0, completedPoints: 3, remainingPoints: 5,
    tasks: [{ status: 'DONE', storyPoints: 3 }, { status: 'IN_PROGRESS', storyPoints: 5 }] })
  assert.equal(data.commitment, 0)
  assert.equal(data.scope, 8)
  assert.equal(data.remaining, 5)
  assert.equal(data.done, 3)
})

test('unestimated tasks count toward progress and zero is a real estimate', () => {
  const data = sprintReport({ tasks: [
    { status: 'IN_REVIEW', storyPoints: null }, { status: 'CHANGES_REQUESTED', storyPoints: 4 },
    { status: 'TODO', storyPoints: 0 }, { status: 'DONE', storyPoints: 2 },
  ] })
  assert.equal(data.unestimated, 1)
  assert.equal(data.done, 2)
  assert.equal(data.remaining, 4)
  assert.equal(data.commitment, undefined)
  assert.deepEqual(data.rows.map(row => row.count), [1, 0, 1, 1, 1])
  assert.equal(sprintReport({ tasks: [] }).scope, 0)
})
