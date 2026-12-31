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
  const overview = { project, percentComplete: 40, currentSprint: null }
  const home = summarise([{ project, tasks, overview }], 'me')
  assert.deepEqual(home.mine.map((t) => t.id), ['sooner', 'later'])
  assert.deepEqual(home.available.map((t) => t.id), ['free'])
  assert.equal(home.projects[0].percent, 40)
  assert.equal(home.projects[0].status, 'In progress')
  assert.deepEqual(home.sprints, [])
})

test('shows only an active sprint, with its progress', () => {
  const overview = { project, percentComplete: 38, currentSprint: { status: 'ACTIVE', progress: { done: 3, total: 8 } } }
  assert.equal(summarise([{ project, tasks: [], overview }], 'me').sprints[0].percent, 38)
  overview.currentSprint.status = 'PLANNED'
  assert.equal(summarise([{ project, tasks: [], overview }], 'me').sprints.length, 0)
})

test('handles empty and archived projects', () => {
  assert.equal(summarise([], 'me').projects.length, 0)
  const overview = { project: { ...project, status: 'NOT_STARTED' }, percentComplete: 0, currentSprint: null }
  const empty = summarise([{ project, tasks: [], overview }], 'me').projects[0]
  assert.deepEqual([empty.percent, empty.status], [0, 'Not started'])
  const old = summarise([{ project: { ...project, archivedAt: '2026-01-01' }, tasks, overview: null }], 'me')
  assert.equal(old.mine.length + old.available.length, 0)
})

test('does not treat visible completed tasks as the whole project', () => {
  const overview = { project, percentComplete: 25, currentSprint: null }
  const data = [{ project, tasks: [task('visible', 'DONE', 'me')], overview }]
  const home = summarise(data, 'me')
  assert.equal(home.projects[0].percent, 25)
  assert.equal(home.projects[0].status, 'In progress')
})

test('unavailable progress is distinct from zero and does not hide open tasks', () => {
  const home = summarise([{ project, tasks, overview: null }], 'me')
  assert.equal(home.projects[0].percent, null)
  assert.equal(home.mine.length, 2)
  assert.equal(home.available.length, 1)
  const zero = { project, currentSprint: null, percentComplete: 0 }
  assert.equal(summarise([{ project, tasks, overview: zero }], 'me').projects[0].percent, 0)
})

test('a restricted summary with all work complete has a completed label', () => {
  const overview = { project, percentComplete: 100, currentSprint: null }
  const home = summarise([{ project, tasks: [], overview }], 'me')
  assert.equal(home.projects[0].status, 'Completed')
})
