import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/features/student-tasks/NoProjectAssigned.tsx', import.meta.url), 'utf8')

test('empty workspace shows the designed message', () => {
  assert.ok(source.includes("title = 'No project assigned yet'"))
  assert.ok(source.includes('when a teacher assigns your team to a project.'))
})

test('empty workspace text comes from props', () => {
  assert.ok(source.includes('<h2 id="npa-title">{title}</h2>'))
  assert.ok(source.includes('<p>{description}</p>'))
})
