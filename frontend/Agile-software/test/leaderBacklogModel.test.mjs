import test from 'node:test'
import assert from 'node:assert/strict'
import { backlogRows, showLeaderBacklog } from '../src/features/tasks/leaderBacklogModel.ts'

const state = { leader: true, loading: false, failed: false, taskCount: 0, hasOpenSprint: false }

test('only a leader without an open sprint gets the backlog view', () => {
  assert.equal(showLeaderBacklog(state), true)
  assert.equal(showLeaderBacklog({ ...state, leader: false }), false)
  assert.equal(showLeaderBacklog({ ...state, hasOpenSprint: true }), false)
})

test('a first load or failed load is not shown as an empty sprint', () => {
  assert.equal(showLeaderBacklog({ ...state, loading: true }), false)
  assert.equal(showLeaderBacklog({ ...state, failed: true }), false)
  assert.equal(showLeaderBacklog({ ...state, loading: true, taskCount: 2 }), true)
})

test('backlog rows exclude sprint work and resolve assignee names', () => {
  const rows = backlogRows([
    { sprintId: null, assigneeId: 'a' },
    { sprintId: null, assigneeId: null },
    { sprintId: null, assigneeId: 'gone' },
    { sprintId: 's1', assigneeId: 'a' },
  ], [{ id: 'a', name: 'Member A' }])
  assert.deepEqual(rows.map((row) => row.assignee), ['Member A', null, 'Unknown member'])
})

test('each person keeps one avatar colour in the list', () => {
  const tasks = ['a', 'b', null, 'a'].map((assigneeId) => ({ sprintId: null, assigneeId }))
  assert.deepEqual(backlogRows(tasks, []).map((row) => row.tone), [0, 1, undefined, 0])
})
