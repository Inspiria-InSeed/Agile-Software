import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { groupTasks, sharedSprint } from '../src/features/student-tasks/claimTaskModel.ts'

const tasks = [
  { key: 'T-1', title: 'Design board', assigneeId: 'me', sprintName: 'Sprint 02' },
  { key: 'T-2', title: 'Write checklist', assigneeId: null, sprintName: 'Sprint 02' },
  { key: 'T-3', title: 'Other work', assigneeId: 'other' },
]
const free = (task) => !task.assigneeId

test('splits my tasks from available tasks', () => {
  const [mine, available] = groupTasks(tasks, 'me', '', free)
  assert.deepEqual(mine.items.map((t) => t.key), ['T-1'])
  assert.deepEqual(available.items.map((t) => t.key), ['T-2'])
})

test('search matches key or title', () => {
  const [mine, available] = groupTasks(tasks, 'me', ' CHECKLIST ', free)
  assert.equal(mine.items.length, 0)
  assert.equal(available.items.length, 1)
})

test('sprint label needs a single sprint', () => {
  assert.equal(sharedSprint(tasks), 'Sprint 02')
  assert.equal(sharedSprint([...tasks, { sprintName: 'Sprint 03' }]), undefined)
})

test('claiming is confirmed in a popup', () => {
  const source = readFileSync(new URL('../src/features/student-tasks/StudentTasks.tsx', import.meta.url), 'utf8')
  assert.ok(source.includes('title="Claim this task?"'))
  assert.equal(source.split("kind: 'claim'").length - 1, 1)
})

test('an empty board shows the no tasks message', () => {
  const source = readFileSync(new URL('../src/features/student-tasks/StudentTasks.tsx', import.meta.url), 'utf8')
  assert.ok(source.includes('!available.length ?'))
  assert.ok(source.includes('No tasks yet'))
})
