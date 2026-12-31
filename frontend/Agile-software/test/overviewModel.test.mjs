import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overviewModel } from '../src/features/student-tasks/overviewModel.ts'

const task = (id, status, assigneeId = null, dueDate = null) => ({ id, status, assigneeId, dueDate })
const tasks = [
  task('later', 'TODO', 'me', '2026-12-31'),
  task('sooner', 'IN_PROGRESS', 'me', '2026-12-30'),
  task('finished', 'DONE', 'me'),
  task('free', 'TODO'),
  task('other', 'TODO', 'someone'),
]
const overview = { percentComplete: 30, currentSprint: { progress: { done: 3, total: 8 } } }

test('lists my open tasks by due date and counts claimable ones', () => {
  const model = overviewModel(tasks, overview, 'me')
  assert.deepEqual(model.mine.map((t) => t.id), ['sooner', 'later'])
  assert.equal(model.available, 1)
  assert.equal(model.complete, 30)
  assert.equal(model.sprint.percent, 38)
})

test('handles no tasks, no sprint and an empty sprint', () => {
  const empty = overviewModel([], { percentComplete: 0, currentSprint: null }, 'me')
  assert.deepEqual([empty.mine.length, empty.available, empty.sprint], [0, 0, null])
  const blank = { percentComplete: 0, currentSprint: { progress: { done: 0, total: 0 } } }
  assert.equal(overviewModel([], blank, 'me').sprint.percent, 0)
})

test('offers nothing to claim in an archived project', () => {
  assert.equal(overviewModel(tasks, overview, 'me', true).available, 0)
})

test('a failed summary keeps the task list usable without inventing progress', () => {
  const model = overviewModel(tasks, null, 'me')
  assert.equal(model.complete, null)
  assert.equal(model.sprint, null)
  assert.deepEqual(model.mine.map((t) => t.id), ['sooner', 'later'])
  assert.equal(model.available, 1)
})
