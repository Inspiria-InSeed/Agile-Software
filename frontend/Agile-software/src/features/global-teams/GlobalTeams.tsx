import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Users, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { createTeam, getStudents, getTeams, saveTeam, TEAM_STATUS_LABELS } from '../../api/teamsApi'
import { getWorkspaceContext } from '../../api/workspaceApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { ProjectMetadata, Team, TeamMember } from '../../types'

// Slide-over view for one team, including leader actions and an isolated add-member modal.
function GlobalTeamDetailsPanel({ team, project, onClose, onUpdate }: { team: Team; project: ProjectMetadata; onClose: () => void; onUpdate: (team: Team) => void }) {
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')

  async function memberAction(member: TeamMember, action: 'leader' | 'remove') {
    const members = action === 'remove'
      ? team.members.filter((item) => item.id !== member.id)
      : team.members.map((item) => ({ ...item, isLeader: item.id === member.id }))
    const result = await saveTeam({ ...team, members, status: members.length ? team.status : TEAM_STATUS_LABELS.free })
    if (result.error || !result.data) setError(result.error ?? 'Unable to update team members.')
    else onUpdate(result.data)
  }

  return (
    <SectionErrorBoundary section="Team details panel">
      <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
        <aside className="details-drawer" role="dialog" aria-modal="true" aria-labelledby="global-team-details-title">
          <header className="drawer-header">
            <div><p className="eyebrow">TEAM DETAILS</p><h2 id="global-team-details-title">{team.name}</h2></div>
            <button type="button" className="icon-button" aria-label="Close team details" onClick={onClose}><X size={20} /></button>
          </header>
          <div className="drawer-body">
            <div className="drawer-summary">
              <span className="team-icon-badge"><Users size={20} /></span>
              <span><strong>{team.status}</strong><small>{team.members.length} members</small></span>
              <span className={`status-pill ${team.status === TEAM_STATUS_LABELS.free ? 'status-free' : 'status-occupied'}`}>{team.status}</span>
            </div>
            <p className="assigned-project-link">{team.status === TEAM_STATUS_LABELS.occupied ? <>Assigned project: <Link to="/workspace/project">{project.title}</Link></> : 'No project assigned'}</p>
            {error && <p className="inline-error" role="alert">{error}</p>}
            <SectionErrorBoundary section="Team detail member list">
              <div className="panel-heading drawer-section-heading"><h3>Team members</h3><span>{team.members.length}</span></div>
              <div className="member-list">
                {team.members.map((member) => (
                  <div className="member-row" key={member.id}>
                    <span className="avatar avatar-small">{member.avatar}</span>
                    <span className="member-name"><strong>{member.name}</strong><small>{member.email}</small></span>
                    {member.isLeader && <span className="leader-badge">Leader</span>}
                    <SectionErrorBoundary section={`Global member actions for ${member.name}`}>
                      <ActionMenu label={`global-detail-member-actions-${member.id}`} actions={[
                        { label: 'Appoint as team leader', onSelect: () => void memberAction(member, 'leader') },
                        { label: 'Remove from team', danger: true, icon: <Trash2 size={15} />, onSelect: () => void memberAction(member, 'remove') },
                      ]} />
                    </SectionErrorBoundary>
                  </div>
                ))}
                {!team.members.length && <p className="empty-state">No members in this team yet.</p>}
              </div>
            </SectionErrorBoundary>
            <button type="button" className="button button-primary drawer-add" onClick={() => setAdding(true)}><Plus size={16} />Add members</button>
          </div>
          {adding && <SectionErrorBoundary section="Global team add members dialog"><GlobalAddMembersModal team={team} onClose={() => setAdding(false)} onSave={(updated) => { onUpdate(updated); setAdding(false) }} /></SectionErrorBoundary>}
        </aside>
      </div>
    </SectionErrorBoundary>
  )
}

// Selects eligible students for the currently opened team without duplicating existing members.
function GlobalAddMembersModal({ team, onClose, onSave }: { team: Team; onClose: () => void; onSave: (team: Team) => void }) {
  const [students, setStudents] = useState<TeamMember[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.all([getStudents(), getTeams()]).then(([studentResult, teamResult]) => {
      if (!active) return
      if (studentResult.error || teamResult.error) setError(studentResult.error ?? teamResult.error ?? 'Unable to load available students.')
      else {
        setStudents(studentResult.data ?? [])
        setTeams(teamResult.data ?? [])
      }
    })
    return () => { active = false }
  }, [])
  const assignedStudentIds = new Set(teams.flatMap((item) => item.members.map((member) => member.id)))
  const available = students.filter((student) => !assignedStudentIds.has(student.id))
  const matching = available.filter((student) => `${student.name} ${student.email}`.toLowerCase().includes(query.trim().toLowerCase()))
  const toggle = (id: string) => setSelectedIds((existing) => {
    const updated = new Set(existing)
    if (updated.has(id)) updated.delete(id)
    else updated.add(id)
    return updated
  })
  async function submit() {
    const members = Array.from(new Map([...team.members, ...available.filter((student) => selectedIds.has(student.id))].map((member) => [member.id, member])).values())
    const result = await saveTeam({ ...team, members, status: members.length ? team.status : TEAM_STATUS_LABELS.free })
    if (result.error || !result.data) setError(result.error ?? 'Unable to update team members.')
    else onSave(result.data)
  }
  return (
    <SectionErrorBoundary section="Add members dialog">
      <Modal title="Add members" subtitle={team.name} onClose={onClose} labelledBy="global-team-add-members-title">
        <div className="modal-body">
          <SearchInput id="global-team-member-search" value={query} onChange={setQuery} placeholder="Search by name or institutional email..." />
          {error && <p className="inline-error" role="alert">{error}</p>}
          <div className="student-picker">
            {matching.map((student) => <label className="student-option" key={student.id}><input type="checkbox" checked={selectedIds.has(student.id)} onChange={() => toggle(student.id)} /><span className="avatar avatar-small">{student.avatar}</span><span>{student.name}<small>{student.email}</small></span></label>)}
            {!matching.length && <p className="empty-state">No available students match your search.</p>}
          </div>
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={!selectedIds.size} onClick={() => void submit()}>Add selected members</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Lists teams and opens the corresponding detail panel when a team name is selected.
function GlobalTeamsTable({ teams, onOpen, onUpdate, onError }: { teams: Team[]; onOpen: (team: Team) => void; onUpdate: (team: Team) => void; onError: (message: string) => void }) {
  return (
    <SectionErrorBoundary section="Global teams table">
      <div className="table-scroll" role="region" aria-label="Teams list" tabIndex={0}>
        <table className="data-table global-team-table">
          <thead><tr><th>Team name</th><th>Members</th><th>Team leader</th><th>Availability</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{teams.map((team) => {
            const leader = team.members.find((member) => member.isLeader)
            return <tr key={team.id}>
              <td data-label="Team"><button className="table-link team-name-link" type="button" onClick={() => onOpen(team)}><span className="team-icon-badge team-icon-small"><Users size={15} /></span>{team.name}</button></td>
              <td data-label="Members"><div className="team-member-count"><div className="table-avatars">{team.members.slice(0, 3).map((member) => <span className="avatar avatar-small" title={member.name} key={member.id}>{member.avatar}</span>)}</div><span className="numeric-date">{team.members.length}</span></div></td>
              <td data-label="Team leader">{leader ? <span className="leader-inline"><span className="avatar avatar-tiny">{leader.avatar}</span>{leader.name}<span className="leader-badge">Leader</span></span> : <span className="muted">Not appointed</span>}</td>
              <td data-label="Availability"><span className={`status-pill ${team.status === TEAM_STATUS_LABELS.free ? 'status-free' : 'status-occupied'}`}>{team.status}</span></td>
              <td data-label="Actions"><SectionErrorBoundary section={`Actions for ${team.name}`}><ActionMenu label={`global-team-actions-${team.id}`} actions={[
                { label: 'View team details', onSelect: () => onOpen(team) },
                { label: 'Add members', onSelect: () => onOpen(team) },
                { label: team.status === TEAM_STATUS_LABELS.free ? 'Mark occupied' : 'Mark free', onSelect: () => {
                  const updated = { ...team, status: team.status === TEAM_STATUS_LABELS.free ? TEAM_STATUS_LABELS.occupied : TEAM_STATUS_LABELS.free }
                  void saveTeam(updated).then((result) => {
                    if (result.error || !result.data) onError(result.error ?? 'Unable to update team status.')
                    else onUpdate(result.data)
                  })
                } },
              ]} /></SectionErrorBoundary></td>
            </tr>
          })}</tbody>
        </table>
        {!teams.length && <p className="empty-state roomy">No teams match these filters.</p>}
      </div>
    </SectionErrorBoundary>
  )
}

// Owns global team loading, filtering, and selection state for the teams route.
export default function GlobalTeams() {
  const [teams, setTeams] = useState<Team[]>([])
  const [project, setProject] = useState<ProjectMetadata | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.all([getTeams(), getWorkspaceContext()]).then(([teamResult, workspaceResult]) => {
      if (!active) return
      if (teamResult.error || workspaceResult.error) setError(teamResult.error ?? workspaceResult.error ?? 'Unable to load teams.')
      else {
        setTeams(teamResult.data ?? [])
        setProject(workspaceResult.data?.project ?? null)
      }
    })
    return () => { active = false }
  }, [])
  const filtered = useMemo(() => teams.filter((team) =>
    `${team.name} ${team.members.map((member) => member.name).join(' ')}`.toLowerCase().includes(query.toLowerCase()) &&
    (status === 'all' || team.status === status)), [teams, query, status])
  const teamStatuses = Array.from(new Set(teams.map((team) => team.status)))
  const freeCount = teams.filter((team) => team.status === TEAM_STATUS_LABELS.free).length
  const occupiedCount = teams.filter((team) => team.status === TEAM_STATUS_LABELS.occupied).length
  const updateTeam = (team: Team) => {
    setTeams((current) => current.map((item) => item.id === team.id ? team : item))
    setSelectedTeam(team)
  }
  return (
    <div className="feature-page">
      <div className="page-heading">
        <div className="feature-title-lockup"><span className="team-icon-badge"><Users size={20} /></span><div><h1>Teams</h1><p className="page-description">{teams.length} teams · {freeCount} free · {occupiedCount} occupied</p></div></div>
        <button type="button" className="button button-primary" onClick={() => setSelectedTeam({ id: '', name: '', status: TEAM_STATUS_LABELS.free, members: [] })}><Plus size={17} />Create team</button>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <section className="panel-card">
        <div className="table-toolbar">
          <SearchInput id="global-teams-search" value={query} onChange={setQuery} placeholder="Search teams..." />
          <label className="filter-control"><select aria-label="Filter teams by availability" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All teams</option>{teamStatuses.map((teamStatus) => <option key={teamStatus} value={teamStatus}>{teamStatus}</option>)}</select></label>
        </div>
        <GlobalTeamsTable teams={filtered} onOpen={setSelectedTeam} onUpdate={updateTeam} onError={setError} />
      </section>
      {selectedTeam && selectedTeam.id && project && <GlobalTeamDetailsPanel key={selectedTeam.id} team={selectedTeam} project={project} onClose={() => setSelectedTeam(null)} onUpdate={updateTeam} />}
      {selectedTeam && !selectedTeam.id && project && <CreateTeamPrompt onClose={() => setSelectedTeam(null)} onCreate={(team) => { setTeams((current) => [...current, team]); setSelectedTeam(team) }} project={project} />}
    </div>
  )
}

// Creates a new free team and reports failures inline instead of breaking the page.
function CreateTeamPrompt({ onClose, onCreate, project }: { onClose: () => void; onCreate: (team: Team) => void; project: ProjectMetadata }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  async function submit() {
    const result = await createTeam(name, [])
    if (result.error || !result.data) setError(result.error ?? 'Unable to create team.')
    else onCreate(result.data)
  }
  return <SectionErrorBoundary section="Create team dialog"><Modal title="Create team" subtitle={`${project.title} (${project.code})`} onClose={onClose} labelledBy="global-create-team-title"><div className="modal-body"><label className="field-label" htmlFor="global-create-team-name">Team name</label><input id="global-create-team-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter a team name" />{error && <p className="inline-error" role="alert">{error}</p>}<footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={!name.trim()} onClick={() => void submit()}>Create team</button></footer></div></Modal></SectionErrorBoundary>
}
