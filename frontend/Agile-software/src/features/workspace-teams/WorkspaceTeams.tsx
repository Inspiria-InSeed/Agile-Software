import { useCallback, useState, type FormEvent } from 'react'
import { Plus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, date, initial, label, type Account, type Project, type Team } from '../../api/workspace'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { errorMessage, useResource } from '../../components/common/useResource'

function StudentPicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const students = useResource(api.availableStudents)
  const [query, setQuery] = useState('')
  const filter = (account: Account) => `${account.name} ${account.email}`.toLowerCase().includes(query.toLowerCase())
  return <div>
    <div className="panel-heading"><strong>Select students</strong><span className="muted">{selected.length} selected</span></div>
    <SearchInput id="student-search" value={query} onChange={setQuery} placeholder="Search by name or email…"/>
    <RequestState {...students} retry={students.reload}/>
    {students.data && <div className="member-picker">{students.data.filter(filter).map((student) => <label className="student-check" key={student.id}>
      <input type="checkbox" checked={selected.includes(student.id)} disabled={!selected.includes(student.id) && selected.length >= 100} onChange={(e) => onChange(e.target.checked ? [...selected, student.id] : selected.filter((id) => id !== student.id))}/>
      <span className="avatar avatar-small">{initial(student.name)}</span><strong>{student.name}</strong><small>{student.email}</small>
    </label>)}{!students.data.filter(filter).length && <p className="empty-state">No available active students found.</p>}</div>}
    <p className="muted">Students already in a team are excluded.</p>
  </div>
}

export function TeamCreateModal({ project, onClose, onSuccess }: { project?: Project; onClose: () => void; onSuccess: (teamId?: string) => void }) {
  const [tab, setTab] = useState<'assign' | 'create'>(project ? 'assign' : 'create')
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [teamId, setTeamId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const teams = useResource(api.teams)
  const free = teams.data?.filter((team) => team.availability === 'FREE') ?? []
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(''); setBusy(true)
    try {
      if (project) {
        const result = tab === 'assign' ? await api.assignTeam(project.id, teamId) : await api.createAndAssign(project.id, name.trim(), selected)
        onSuccess(result.owningTeamId ?? undefined)
      } else {
        const team = await api.createTeam(name.trim(), selected)
        onSuccess(team.id)
      }
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title={project ? 'Assign team' : 'Create team'} subtitle={project ? `${project.title} (${project.key})` : undefined} labelledBy="create-team" onClose={onClose} busy={busy}>
    <form className="modal-body" onSubmit={(e) => void submit(e)}>
      {project && <div className="settings-tabs">{(['assign', 'create'] as const).map((item) => <button key={item} aria-pressed={tab === item} type="button" disabled={busy} className={`settings-tab${tab === item ? ' active' : ''}`} onClick={() => { setTab(item); setError('') }}>{item === 'assign' ? 'Assign team' : 'Create team'}</button>)}</div>}
      {tab === 'assign' ? <div><h3>Available teams</h3><RequestState {...teams} retry={teams.reload}/>
        {free.map((team) => <label className="available-team" key={team.id}><input type="radio" name="team" value={team.id} checked={teamId === team.id} onChange={() => setTeamId(team.id)}/><span><strong>{team.name}</strong><small>{team.memberCount} members · No project assigned</small></span><span className="status-pill status-active">Free</span></label>)}
        {teams.data && !free.length && <p className="empty-state">No free teams. Create a new team instead.</p>}
      </div> : <><label>Team name *<input className="text-input" maxLength={200} required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Team Epsilon"/></label><StudentPicker selected={selected} onChange={setSelected}/></>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || (tab === 'assign' ? !free.some((team) => team.id === teamId) : !name.trim())}>{busy ? 'Saving…' : tab === 'assign' ? 'Assign team' : project ? 'Create & assign' : 'Create team'}</button></footer>
    </form>
  </Modal>
}

function AddMembers({ team, onClose, onSave }: { team: Team; onClose: () => void; onSave: () => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (busy || !selected.length) return
    setBusy(true); setError('')
    try { await api.addMembers(team.id, selected); onSave() }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="Add members" subtitle={team.name} labelledBy="add-members" onClose={onClose} busy={busy}><div className="modal-body">
    <StudentPicker selected={selected} onChange={setSelected}/>
    {error && <p className="inline-error" role="alert">{error}</p>}
    <footer className="modal-footer"><button className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || !selected.length} onClick={() => void submit()}>{busy ? 'Adding…' : 'Add members'}</button></footer>
  </div></Modal>
}

export function TeamDetails({ teamId, onChange, readOnly = false }: { teamId: string; onChange?: () => void; readOnly?: boolean }) {
  const load = useCallback(() => api.team(teamId), [teamId])
  const resource = useResource(load)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<{ id: string; name: string; action: 'remove' | 'leader' } | null>(null)
  function changed() { resource.reload(); onChange?.() }
  async function apply() {
    if (!confirm || busy) return
    setBusy(true); setError('')
    try {
      if (confirm.action === 'remove') await api.removeMember(teamId, confirm.id)
      else await api.appointLeader(teamId, confirm.id)
      setConfirm(null); changed()
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  const team = resource.data
  return <><RequestState {...resource} retry={resource.reload}/>
    {team && <section className="panel-card">
      <div className="panel-heading"><div><h2>{team.name}</h2><p className="muted">{team.memberCount} members · {label(team.availability)} · Leader: {team.leader?.name ?? 'Not appointed'}</p>{team.activeProject && <Link className="document-link" to={`/workspace/project?project=${team.activeProject.id}`}>{team.activeProject.title}</Link>}</div>{!readOnly && <button className="button button-primary" type="button" onClick={() => setAdding(true)}><Plus size={17}/> Add members</button>}</div>
      <div className="table-scroll">
        <table className="data-table members-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Member</th>
              <th scope="col" role="columnheader">Role</th>
              <th scope="col" role="columnheader">Status</th>
              <th scope="col" role="columnheader">Joined on</th>{!readOnly &&
              <th scope="col" role="columnheader">Actions</th>}
            </tr>
          </thead>
          <tbody role="rowgroup">{team.members.map((member) =>
            <tr role="row" key={member.id}>
              <td role="cell"><span className="account-name"><span className="avatar avatar-small">{initial(member.user.name)}</span>{member.user.name}</span></td>
              <td role="cell" data-label="Role">{member.role === 'LEADER' ? 'Team Leader' : 'Member'}</td>
              <td role="cell" data-label="Status">{label(member.user.status)}</td>
              <td role="cell" data-label="Joined on">{date(member.joinedAt)}</td>{!readOnly &&
              <td role="cell" className="member-actions">
              {member.role !== 'LEADER' && member.user.status === 'ACTIVE' && <button className="button button-secondary" onClick={() => { setError(''); setConfirm({ id: member.userId, name: member.user.name, action: 'leader' }) }}>Appoint leader</button>}
              <button className="button button-secondary danger-text" onClick={() => { setError(''); setConfirm({ id: member.userId, name: member.user.name, action: 'remove' }) }}>Remove</button>
              </td>}
            </tr>)}
          </tbody>
        </table>
      {!team.members.length && <p className="empty-state">No members yet.</p>}</div>
      {adding && <AddMembers team={team} onClose={() => setAdding(false)} onSave={() => { setAdding(false); changed() }}/>}
      {confirm && <Modal title={confirm.action === 'remove' ? 'Remove member' : 'Appoint Team Leader'} labelledBy="confirm-team-action" onClose={() => setConfirm(null)} busy={busy}><div className="modal-body">
        <p>{confirm.action === 'remove' ? `Remove ${confirm.name} from this team? Their account will not be deleted.` : `Appoint ${confirm.name} as Team Leader? This replaces the existing leader, if any.`}</p>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <footer className="modal-footer"><button className="button button-secondary" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button><button className="button button-primary" disabled={busy} onClick={() => void apply()}>{busy ? 'Saving…' : 'Confirm'}</button></footer>
      </div></Modal>}
    </section>}
  </>
}

export default function WorkspaceTeams({ project, onChange }: { project: Project; onChange: () => void }) {
  const [assigning, setAssigning] = useState(false)
  return <div className="feature-page">
    <div className="page-heading"><h2>Team</h2></div>
    {project.owningTeamId ? <TeamDetails teamId={project.owningTeamId} readOnly={Boolean(project.archivedAt)} onChange={onChange}/> : <section className="panel-card team-empty"><Users size={58}/><h2>No team has been assigned to this project yet.</h2>{!project.archivedAt && <button className="button button-primary" onClick={() => setAssigning(true)}>Assign team</button>}</section>}
    {assigning && <TeamCreateModal project={project} onClose={() => setAssigning(false)} onSuccess={() => { setAssigning(false); onChange() }}/>}
  </div>
}
