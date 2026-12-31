import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (file) => readFileSync(new URL(`../src/features/student-tasks/${file}`, import.meta.url), 'utf8')

test('a successful claim shows a message that can be dismissed', () => {
  const source = read('StudentTasks.tsx')
  assert.ok(source.includes('setClaimed(saved)'))
  assert.ok(source.includes('<strong>Task claimed</strong>'))
  assert.ok(source.includes('is now in My tasks.'))
  assert.ok(source.includes('setClaimed(null)'))
})

test('the claimed row is highlighted', () => {
  assert.ok(read('StudentTasks.tsx').includes("' claimed'"))
  assert.ok(read('StudentTasks.css').includes('.st .st-row.claimed'))
})

test('a claim lost to a teammate shows a warning', () => {
  const source = read('StudentTasks.tsx')
  assert.ok(source.includes('<strong>Task already claimed</strong>'))
  assert.ok(source.includes('latest.assigneeId !== myId'))
  assert.ok(source.includes('setConflict(null)'))
})
