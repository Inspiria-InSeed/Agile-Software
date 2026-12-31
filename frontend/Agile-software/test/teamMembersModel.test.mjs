import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memberInitials, teamRows } from '../src/features/student-tasks/teamMembersModel.ts'

const member = (id, name, isLeader = false) => ({ id, name, isLeader, email: '', avatar: '' })
const members = [member('1', 'Soham Kundu'), member('me', 'Priya Das'), member('3', 'Ananya Roy', true)]
const me = { id: 'me', email: 'priya@example.com' }

test('orders the leader first, then me, then the rest', () => {
  assert.deepEqual(teamRows(members, me, '').map((row) => row.id), ['3', 'me', '1'])
})

test('shows only my own email when the API sends none', () => {
  assert.deepEqual(teamRows(members, me, '').map((row) => row.email), ['', 'priya@example.com', ''])
})

test('searches by name or email, ignoring case and spaces', () => {
  assert.deepEqual(teamRows(members, me, ' SOHAM ').map((row) => row.id), ['1'])
  assert.deepEqual(teamRows(members, me, 'priya@').map((row) => row.id), ['me'])
  assert.equal(teamRows(members, me, 'nobody').length, 0)
})

test('builds two-letter initials', () => {
  assert.equal(memberInitials('  ananya   roy '), 'AR')
  assert.equal(memberInitials(''), '')
})
