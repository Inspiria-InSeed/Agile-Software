import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sprintSelection } from '../src/features/tasks/sprintSelection.ts'

const task = (id, sprintId, status = 'To do') => ({ id, sprintId, status })
const tasks = [
  task('a', 's', 'In progress'), task('b', null), task('c', 's', 'Complete'),
  task('d', 'other'), task('e', null, 'Complete'), task('f', 's'),
]

test('sprint picker lists current work plus eligible backlog, preserving completed work', () => {
  const selection = sprintSelection(tasks, 's', new Set())
  assert.deepEqual(selection.current.map(t => t.id), ['a', 'c', 'f'])
  assert.deepEqual(selection.backlog.map(t => t.id), ['b'])
  assert.equal(selection.total, 3)
  assert.deepEqual(selection.addTaskIds, [])
  assert.deepEqual(selection.removeTaskIds, [])
})

test('only toggled, editable rows are sent as additions and removals', () => {
  const change = sprintSelection(tasks, 's', new Set(['a', 'b', 'c', 'd', 'e']))
  assert.deepEqual(change.addTaskIds, ['b'])
  assert.deepEqual(change.removeTaskIds, ['a'])
  assert.equal(change.total, 3)
})

test('batch limits apply separately to additions and returns', () => {
  const backlog = Array.from({ length: 51 }, (_, index) => task(String(index), null))
  const all = new Set(backlog.map(t => t.id))
  assert.equal(sprintSelection(backlog, 's', all).overLimit, true)
  assert.equal(sprintSelection(backlog.slice(1), 's', all).overLimit, false)
})
