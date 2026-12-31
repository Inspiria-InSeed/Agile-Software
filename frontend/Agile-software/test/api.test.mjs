import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { api, listAll } from '../src/api/workspace.ts'
import { apiRequest, authorizedRequest, getSession, login, loginWithGoogle, logout } from '../src/api/client.ts'

const realFetch = globalThis.fetch
const session = (token = 'first') => ({ accessToken: token, tokenType: 'Bearer', expiresIn: 900, user: { id: 'teacher', name: 'Teacher', email: 'teacher@example.test', globalRole: 'TEACHER', status: 'ACTIVE' } })
const json = (body, status = 200) => Response.json(body, { status })
const noContent = () => new Response(null, { status: 204 })
const calls = []
function mockFetch(handler) {
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options })
    return handler(url, options)
  }
}
async function signIn() {
  mockFetch(() => json(session()))
  await login('teacher@example.test', 'example-password')
  calls.length = 0
}
afterEach(async () => {
  mockFetch(() => noContent())
  await logout()
  globalThis.fetch = realFetch
  calls.length = 0
})

test('password sign-in stores memory token, uses cookie credentials and supplies bearer', async () => {
  mockFetch((url) => url.endsWith('/auth/login') ? json(session()) : json({ items: [] }))
  await login('teacher@example.test', 'example-password')
  assert.equal(calls[0].credentials, 'include')
  assert.deepEqual(JSON.parse(calls[0].body), { email: 'teacher@example.test', password: 'example-password' })
  assert.equal(calls[0].headers.has('Authorization'), false)
  await authorizedRequest('/projects')
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer first')
  assert.equal(getSession().user.globalRole, 'TEACHER')
})
test('linked Google login sends only ID token', async () => {
  mockFetch(() => json(session()))
  await loginWithGoogle('a.b.c')
  assert.equal(calls[0].url, '/api/auth/login/google')
  assert.deepEqual(JSON.parse(calls[0].body), { idToken: 'a.b.c' })
})
test('concurrent 401s share one refresh and both retry with fresh token', async () => {
  await signIn()
  mockFetch(async (url, options) => {
    if (url.endsWith('/refresh')) { await new Promise((r) => setTimeout(r, 10)); return json(session('fresh')) }
    return options.headers.get('Authorization') === 'Bearer fresh' ? json({ success: true }) : json({ message: 'Expired' }, 401)
  })
  assert.deepEqual(await Promise.all([authorizedRequest('/projects'), authorizedRequest('/teams')]), [{ success: true }, { success: true }])
  assert.equal(calls.filter((c) => c.url.endsWith('/refresh')).length, 1)
  assert.equal(getSession().accessToken, 'fresh')
})
test('403 does not refresh or lose session', async () => {
  await signIn()
  mockFetch(() => json({ message: 'Forbidden' }, 403))
  await assert.rejects(authorizedRequest('/teacher/accounts'), { status: 403 })
  assert.equal(calls.length, 1)
  assert.equal(getSession().accessToken, 'first')
})
test('public 401 does not trigger session refresh', async () => {
  mockFetch(() => json({ message: 'Invalid login' }, 401))
  await assert.rejects(apiRequest('/auth/login'), { status: 401 })
  assert.equal(calls.length, 1)
})
test('second 401 is not retried indefinitely', async () => {
  await signIn()
  mockFetch((url) => url.endsWith('/refresh') ? json(session('fresh')) : json({ message: 'Invalid' }, 401))
  await assert.rejects(authorizedRequest('/projects'), { status: 401 })
  assert.equal(calls.length, 3)
  assert.equal(getSession(), null)
})
test('logout clears session even on failed request', async () => {
  await signIn()
  mockFetch(() => json({ message: 'Database unavailable' }, 503))
  await assert.rejects(logout(), { status: 503 })
  assert.equal(getSession(), null)
})
test('project creation uses Scrum and fetches paginated project lists', async () => {
  await signIn()
  mockFetch((url, options) => {
    if (options.method === 'POST') return json({ id: 'p' }, 201)
    const page = Number(new URL(url, 'http://test').searchParams.get('page'))
    const items = page === 1 ? Array.from({ length: 100 }, (_, i) => ({ id: String(i) })) : [{ id: '100' }]
    return json({ items, total: 101, page, limit: 100 })
  })
  await api.createProject({ title: 'Agile', key: 'AS', description: '' })
  assert.deepEqual(JSON.parse(calls[0].body), { title: 'Agile', key: 'AS', description: '', type: 'SCRUM' })
  assert.equal((await listAll('/projects')).length, 101)
  assert.equal(calls.length, 3)
})
test('assignment and membership use real IDs and atomic creation+assignment', async () => {
  await signIn()
  mockFetch(() => json({ id: 'p' }))
  await api.assignTeam('p', 't')
  await api.createAndAssign('p', 'Team', ['s'])
  await api.addMembers('t', ['s2'])
  await api.appointLeader('t', 's2')
  await api.removeMember('t', 's')
  assert.deepEqual(calls.map(c => [c.method, c.url, c.body && JSON.parse(c.body)]), [
    ['PATCH', '/api/projects/p/team', { teamId: 't' }],
    ['POST', '/api/projects/p/team', { name: 'Team', studentIds: ['s'] }],
    ['POST', '/api/teams/t/members', { studentIds: ['s2'] }],
    ['PATCH', '/api/teams/t/leader', { studentId: 's2' }],
    ['DELETE', '/api/teams/t/members/s', undefined],
  ])
})
test('student picker excludes members of every existing team', async () => {
  await signIn()
  mockFetch((url) => {
    if (url.startsWith('/api/teacher/accounts?')) {
      assert.match(url, /role=STUDENT/); assert.match(url, /status=ACTIVE/)
      return json({ page: 1, limit: 100, items: [{ id: 's1' }, { id: 's2' }, { id: 's3' }], total: 3 })
    }
    if (url.startsWith('/api/teams?')) return json({ page: 1, limit: 100, items: [{ id: 't1' }, { id: 't2' }], total: 2 })
    return json({ members: [{ userId: url.endsWith('t1') ? 's1' : 's2' }] })
  })
  assert.deepEqual(await api.availableStudents(), [{ id: 's3' }])
})
test('story creation and details use project scope and actual story ID', async () => {
  await signIn()
  mockFetch(() => json({ id: 's' }))
  await api.createStory('p', 'Story', 'As a teacher...')
  await api.story('p', 's')
  assert.equal(calls[0].url, '/api/projects/p/stories')
  assert.deepEqual(JSON.parse(calls[0].body), { title: 'Story', description: 'As a teacher...' })
  assert.equal(calls[1].url, '/api/projects/p/stories/s')
})
test('documents are multipart and download remains authenticated', async () => {
  await signIn()
  mockFetch((url) => url.endsWith('/download') ? new Response('pdf content') : json({ items: [] }, 201))
  await api.upload('p', [new File(['pdf content'], 'one.pdf', { type: 'application/pdf' }), new File(['text'], 'two.txt', { type: 'text/plain' })])
  assert.equal(calls[0].headers.has('Content-Type'), false)
  assert.deepEqual(calls[0].body.getAll('files').map(f => f.name), ['one.pdf', 'two.txt'])
  assert.equal(await (await api.download('p', 'doc')).text(), 'pdf content')
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer first')
})

test('student overview uses the assigned project summary without supervisor calls', async () => {
  await signIn()
  const summary = { project: { id: 'p', archivedAt: null }, percentComplete: 33, currentSprint: null, recentWorkUpdates: [] }
  mockFetch(() => json(summary))
  assert.deepEqual(await api.studentOverview('p'), summary)
  assert.deepEqual(calls.map((call) => call.url), ['/api/projects/p/overview'])
})

test('rejects a different project or an invalid completion percentage', async () => {
  await signIn()
  for (const [id, percentComplete] of [['q', 25], ['p', null], ['p', -1], ['p', 101]]) {
    mockFetch(() => json({ project: { id, archivedAt: null }, percentComplete, currentSprint: null }))
    await assert.rejects(api.studentOverview('p'), /Invalid project progress/)
  }
})

test('assignment and priority writes include the values the leader saw', async () => {
  await signIn()
  mockFetch(() => json({}))
  await api.assignTask('p', 't', 'member', null, 'TODO')
  await api.assignTask('p', 't', 'leader', 'member', 'IN_PROGRESS')
  await api.setPriority('p', 't', 'HIGH', 'LOW')
  assert.deepEqual(calls.map(({ method, url, body }) => [method, url, JSON.parse(body)]), [
    ['PATCH', '/api/projects/p/tasks/t/assignee', { assigneeId: 'member', expectedAssigneeId: null, expectedStatus: 'TODO' }],
    ['PATCH', '/api/projects/p/tasks/t/assignee', { assigneeId: 'leader', expectedAssigneeId: 'member', expectedStatus: 'IN_PROGRESS' }],
    ['PATCH', '/api/projects/p/tasks/t/priority', { priority: 'HIGH', expectedPriority: 'LOW' }],
  ])
})

test('sprint editing and all three completion payloads use the project sprint routes', async () => {
  await signIn()
  mockFetch(() => json({}))
  await api.updateSprint('p', 'a', { goal: 'Ship' })
  const choices = [{}, { destination: 'BACKLOG' }, { destination: 'SPRINT', targetSprintId: 'b' }]
  for (const choice of choices) await api.completeSprint('p', 'a', choice)
  assert.deepEqual(calls.map(({ method, url, body }) => [method, url, JSON.parse(body)]), [
    ['PATCH', '/api/projects/p/sprints/a', { goal: 'Ship' }],
    ...choices.map((choice) => ['POST', '/api/projects/p/sprints/a/complete', choice]),
  ])
})

test('expanded work history follows all pages independently of the six recent updates', async () => {
  await signIn()
  mockFetch(() => json({ page: calls.length, total: 2, items: [{ id: calls.length }] }))
  assert.deepEqual(await api.workHistory('p'), [{ id: 1 }, { id: 2 }])
  assert.deepEqual(calls.map(({ url }) => url), [
    '/api/projects/p/overview/updates?page=1&limit=100',
    '/api/projects/p/overview/updates?page=2&limit=100',
  ])
})

test('sprint history and details use project-scoped requests with authentication', async () => {
  await signIn()
  const record = { id: 's', status: 'COMPLETED', tasks: [{ id: 'carried', status: 'TODO' }] }
  mockFetch(url => json(url.endsWith('/sprints') ? [record] : record))
  assert.deepEqual(await api.sprints('p'), [record])
  assert.deepEqual(await api.sprint('p', 's'), record)
  assert.deepEqual(calls.map(c => c.url), ['/api/projects/p/sprints', '/api/projects/p/sprints/s'])
  for (const call of calls) assert.equal(new Headers(call.headers).get('authorization'), 'Bearer first')
})

test('edit sprint saves metadata, additions and returns with one PATCH', async () => {
  await signIn()
  mockFetch(() => json({ id: 's' }))
  const changes = { name: 'Next demo', addTaskIds: ['a'], removeTaskIds: ['b'] }
  await api.updateSprint('p', 's', changes)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].method, 'PATCH')
  assert.equal(calls[0].url, '/api/projects/p/sprints/s')
  assert.deepEqual(JSON.parse(calls[0].body), changes)
})
