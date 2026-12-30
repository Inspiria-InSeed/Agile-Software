import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarise } from '../src/features/student-tasks/homeSummary.ts'

const project = { id: 'p', title: 'Agile', archivedAt: null }
const task = (id, status, assigneeId = null, dueDate = null) => ({ id, status, assigneeId, dueDate })
const tasks = [
  task('later', 'TODO', 'me', '2026-12-31'),
  task('sooner', 'IN_PROGRESS', 'me', '2026-12-30'),
  task('finished', 'DONE', 'me'),
  task('free', 'TODO'),
  task('other', 'TODO', 'someone'),
]

test('counts open and claimable tasks and project completion', () => {
  const home = summarise([{ project, tasks, overview: null }], 'me')
  assert.deepEqual(home.mine.map((t) => t.id), ['sooner', 'later'])
  assert.deepEqual(home.available.map((t) => t.id), ['free'])
  assert.equal(home.projects[0].percent, 20)
  assert.equal(home.projects[0].status, 'In progress')
  assert.deepEqual(home.sprints, [])
})

test('shows only an active sprint, with its progress', () => {
  const overview = { currentSprint: { status: 'ACTIVE', progress: { done: 3, total: 8 } } }
  assert.equal(summarise([{ project, tasks: [], overview }], 'me').sprints[0].percent, 38)
  overview.currentSprint.status = 'PLANNED'
  assert.equal(summarise([{ project, tasks: [], overview }], 'me').sprints.length, 0)
})

test('handles empty and archived projects', () => {
  assert.equal(summarise([], 'me').projects.length, 0)
  const empty = summarise([{ project, tasks: [], overview: null }], 'me').projects[0]
  assert.deepEqual([empty.percent, empty.status], [0, 'Not started'])
  const old = summarise([{ project: { ...project, archivedAt: '2026-01-01' }, tasks, overview: null }], 'me')
  assert.equal(old.mine.length + old.available.length, 0)
})
