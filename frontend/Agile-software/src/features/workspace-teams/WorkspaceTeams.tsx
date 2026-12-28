import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Users } from 'lucide-react'
import { assignProjectTeam, createTeam, getProjectTeamAssignment, getStudents, getTeams, saveTeam, TEAM_STATUS_LABELS } from '../../api/teamsApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { Team, TeamMember } from '../../types'

interface ModalProps {
  onClose: () => void
}

// Assigns an available team or creates a new project team from selected students.
function AssignTeamModal({ onClose, projectTitle, projectCode, onAssign }: ModalProps & { projectTitle: string; projectCode: string; onAssign: (team: Team) => Promise<boolean> }) {
  const [tab, setTab] = useState<'assign' | 'create'>('assign')
  const [teams, setTeams] = useState<Team[]>([])
  const [students, setStudents] = useState<TeamMember[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [studentQuery, setStudentQuery] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.all([getTeams(), getStudents()]).then(([teamResult, studentResult]) => {
      if (!active) return
      if (teamResult.error || studentResult.error) setError(teamResult.error ?? studentResult.error ?? 'Unable to load team data.')
      else {
        setTeams(teamResult.data ?? [])
        setStudents(studentResult.data ?? [])
      }
    })
    return () => { active = false }
  }, [])

  const availableTeams = teams.filter((team) => team.status === TEAM_STATUS_LABELS.free)
  const visibleStudents = students.filter((student) =>
    `${student.name} ${student.email}`.toLowerCase().includes(studentQuery.trim().toLowerCase()))
  const toggleStudent = (id: string) => setSelectedIds((current) => {
    const updated = new Set(current)
    if (updated.has(id)) updated.delete(id)
    else updated.add(id)
    return updated
  })

  async function assign(team: Team) {
    setBusy(true)
    setError('')
    try {
      if (await onAssign(team)) onClose()
      else setError('Unable to assign this team. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreate() {
    setBusy(true)
    setError('')
    try {
      const selectedStudents = students.filter((student) => selectedIds.has(student.id))
      const result = await createTeam(name, selectedStudents)
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to create team.')
        return
      }
      if (await onAssign(result.data)) onClose()
      else setError('The team was created but could not be assigned.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Assign team" subtitle={`${projectTitle} (${projectCode})`} onClose={onClose} labelledBy="workspace-assign-team-title">
      <div className="tabs modal-tabs" role="tablist" aria-label="Team assignment options">
        <button type="button" role="tab" aria-selected={tab === 'assign'} className={tab === 'assign' ? 'selected' : ''} onClick={() => setTab('assign')}>Assign team</button>
        <button type="button" role="tab" aria-selected={tab === 'create'} className={tab === 'create' ? 'selected' : ''} onClick={() => setTab('create')}>Create team</button>
      </div>
      {error && <p className="inline-error modal-error" role="alert">{error}</p>}
      {tab === 'assign' ? (
        <div className="modal-body">
          <div className="available-heading"><strong>Available teams</strong><span>{availableTeams.length} free</span></div>
          <div className="choice-list">
            {availableTeams.map((team) => (
              <label className={`choice-row${selectedTeamId === team.id ? ' selected' : ''}`} key={team.id}>
                <input type="radio" name="workspace-available-team" checked={selectedTeamId === team.id} onChange={() => setSelectedTeamId(team.id)} />
                <span className="choice-team-copy"><strong>{team.name}</strong><small>No project assigned</small></span>
                <span className="choice-avatars">{team.members.slice(0, 3).map((member) => <span className="avatar avatar-small" key={member.id}>{member.avatar}</span>)}</span>
                <span className="status-pill status-free">{TEAM_STATUS_LABELS.free}</span>
              </label>
            ))}
            {!availableTeams.length && <p className="empty-state">There are no free teams available.</p>}
          </div>
          <footer className="modal-footer">
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="button button-primary" disabled={!selectedTeamId || busy} onClick={() => {
              const team = availableTeams.find((item) => item.id === selectedTeamId)
              if (team) void assign(team)
            }}>Assign team</button>
          </footer>
        </div>
      ) : (
        <div className="modal-body">
          <label className="field-label" htmlFor="workspace-new-team-name">Team name <span className="required-mark">*</span></label>
          <input id="workspace-new-team-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Team Epsilon" />
          <div className="student-picker-heading"><strong>Select students</strong><span>{selectedIds.size} selected</span></div>
          <SearchInput id="workspace-student-picker-search" value={studentQuery} onChange={setStudentQuery} placeholder="Search by name or institutional email..." />
          <div className="student-picker">
            {visibleStudents.map((student) => (
              <label className="student-option" key={student.id}>
                <input type="checkbox" checked={selectedIds.has(student.id)} onChange={() => toggleStudent(student.id)} />
                <span className="avatar avatar-small">{student.avatar}</span>
                <span>{student.name}<small>{student.email}</small></span>
              </label>
            ))}
            {!visibleStudents.length && <p className="empty-state">No students match your search.</p>}
          </div>
          <footer className="modal-footer modal-footer-with-note">
            <span className="muted">{students.length} registered {students.length === 1 ? 'student' : 'students'}</span>
            <span className="footer-actions">
              <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
              <button type="button" className="button button-primary" disabled={!name.trim() || busy} onClick={() => void handleCreate()}>Create &amp; assign</button>
            </span>
          </footer>
        </div>
      )}
    </Modal>
  )
}

// Adds only available students and keeps selections unique before saving membership changes.
function AddMembersModal({ team, onClose, onSave }: ModalProps & { team: Team; onSave: (team: Team) => void }) {
  const [students, setStudents] = useState<TeamMember[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
  const shown = available.filter((student) => `${student.name} ${student.email}`.toLowerCase().includes(query.trim().toLowerCase()))
  const toggle = (id: string) => setSelected((current) => {
    const updated = new Set(current)
    if (updated.has(id)) updated.delete(id)
    else updated.add(id)
    return updated
  })
  async function save() {
    setBusy(true)
    setError('')
    try {
      const addedMembers = available.filter((student) => selected.has(student.id))
      const membersById = new Map([...team.members, ...addedMembers].map((member) => [member.id, member]))
      const result = await saveTeam({ ...team, members: Array.from(membersById.values()) })
      if (result.error || !result.data) setError(result.error ?? 'Unable to update members.')
      else onSave(result.data)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Add members" subtitle={team.name} onClose={onClose} labelledBy="workspace-add-members-title">
      <div className="modal-body">
        <SearchInput id="workspace-member-search" value={query} onChange={setQuery} placeholder="Search members..." />
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="student-picker">
          {shown.map((student) => (
            <label className="student-option" key={student.id}>
              <input type="checkbox" checked={selected.has(student.id)} onChange={() => toggle(student.id)} />
              <span className="avatar avatar-small">{student.avatar}</span>
              <span>{student.name}<small>{student.email}</small></span>
            </label>
          ))}
          {!shown.length && <p className="empty-state">No available students match your search.</p>}
        </div>
        <footer className="modal-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="button button-primary" disabled={!selected.size || busy} onClick={() => void save()}>Add selected members</button>
        </footer>
      </div>
    </Modal>
  )
}

// Renders team membership and exposes leader/removal actions for each member.
function TeamMemberTable({ team, onMemberAction }: { team: Team; onMemberAction: (member: TeamMember, action: 'leader' | 'remove') => void }) {
  return (
    <SectionErrorBoundary section="Assigned team member table">
      <div className="table-scroll" role="region" aria-label="Team members" tabIndex={0}>
        <table className="data-table member-data-table">
          <thead><tr><th>Member</th><th>Role</th><th>Joined on</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{team.members.map((member) => (
            <tr key={member.id}>
              <td><span className="account-name"><span className="avatar avatar-small">{member.avatar}</span><span><strong>{member.name}</strong><small className="member-email">{member.email}</small></span></span></td>
              <td><span className={`role-badge${member.isLeader ? ' role-leader' : ''}`}>{member.isLeader ? 'Team leader' : 'Member'}</span></td>
              <td className="numeric-date">{member.joinedAt ?? '—'}</td>
              <td><SectionErrorBoundary section={`Actions for ${member.name}`}><ActionMenu label={`workspace-member-actions-${member.id}`} actions={[
                { label: 'Appoint as team leader', onSelect: () => onMemberAction(member, 'leader') },
                { label: 'Remove from team', danger: true, icon: <Trash2 size={15} />, onSelect: () => onMemberAction(member, 'remove') },
              ]} /></SectionErrorBoundary></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </SectionErrorBoundary>
  )
}

// Shows the assigned project team, member search, and membership controls.
function AssignedTeamView({
  team,
  projectTitle,
  onAssign,
  onUnassign,
  onUpdate,
}: {
  team: Team | null
  projectTitle: string
  onAssign: () => void
  onUnassign: () => void
  onUpdate: (team: Team) => void
}) {
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [memberSearchValue, setMemberSearchValue] = useState('')

  const visibleTeam = useMemo(() => team ? {
    ...team,
    members: team.members.filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(memberSearchValue.trim().toLowerCase())),
  } : null, [team, memberSearchValue])

  async function memberAction(member: TeamMember, action: 'leader' | 'remove') {
    if (!team) return
    const members = action === 'remove'
      ? team.members.filter((item) => item.id !== member.id)
      : team.members.map((item) => ({ ...item, isLeader: item.id === member.id }))
    const result = await saveTeam({ ...team, members })
    if (result.error || !result.data) setError(result.error ?? 'Unable to update the team.')
    else onUpdate(result.data)
  }

  return (
    <SectionErrorBoundary section="Assigned team">
      <section className="panel-card assigned-team-card">
        {team ? (
          <>
            <header className="assigned-team-heading">
              <div className="assigned-team-title">
                <span className="team-icon-badge"><Users size={20} /></span>
                <div><h2>{team.name}</h2><p>{team.members.length} members <span>·</span> Assigned project: <strong>{projectTitle}</strong></p></div>
                <span className={`status-pill status-${team.status.toLowerCase()}`}>{team.status}</span>
              </div>
              <button className="button button-secondary" type="button" onClick={onAssign}>Change team</button>
            </header>
            {error && <p className="inline-error" role="alert">{error}</p>}
            <div className="member-toolbar">
              <SearchInput id="workspace-assigned-members-search" value={memberSearchValue} onChange={setMemberSearchValue} placeholder="Search members..." />
              <div className="member-toolbar-actions">
                <button className="button button-primary" type="button" onClick={() => setAdding(true)}><Plus size={16} />Add members</button>
                <button className="text-action unassign-action" type="button" onClick={onUnassign}>Unassign team</button>
              </div>
            </div>
            {visibleTeam && <TeamMemberTable team={visibleTeam} onMemberAction={(member, action) => void memberAction(member, action)} />}
          </>
        ) : (
          <div className="unassigned-state">
            <span className="team-icon-badge"><Users size={20} /></span>
            <div><h2>No team has been assigned to this project yet.</h2><p>Select an available team or create one for {projectTitle}.</p></div>
            <button className="button button-primary" type="button" onClick={onAssign}><Plus size={16} />Assign team</button>
          </div>
        )}
        {adding && team && <SectionErrorBoundary section="Add members dialog"><AddMembersModal team={team} onClose={() => setAdding(false)} onSave={(updated) => { onUpdate(updated); setAdding(false) }} /></SectionErrorBoundary>}
      </section>
    </SectionErrorBoundary>
  )
}

// Loads assignment data and coordinates assign, unassign, leader, and member updates.
export default function WorkspaceTeams({ projectTitle, projectCode, onAssignmentChange }: { projectTitle: string; projectCode: string; onAssignmentChange?: (team: Team | null) => void }) {
  const [teams, setTeams] = useState<Team[]>([])
  const [assignedId, setAssignedId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void getProjectTeamAssignment().then((result) => {
      if (!active) return
      if (result.error) setError(result.error)
      else if (result.data) {
        setTeams(result.data.teams)
        setAssignedId(result.data.assignedTeam?.id ?? '')
      }
    })
    return () => { active = false }
  }, [])
  const assignedTeam = useMemo(() => teams.find((team) => team.id === assignedId) ?? null, [teams, assignedId])
  useEffect(() => { onAssignmentChange?.(assignedTeam) }, [assignedTeam, onAssignmentChange])

  function updateTeam(team: Team) {
    setTeams((current) => current.some((item) => item.id === team.id) ? current.map((item) => item.id === team.id ? team : item) : [...current, team])
  }

  async function commitAssignment(nextTeam: Team) {
    const result = await assignProjectTeam(nextTeam.id)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to assign the selected team.')
      return false
    }
    setTeams(result.data.teams)
    setAssignedId(result.data.assignedTeam?.id ?? '')
    return true
  }

  async function unassignTeam() {
    if (!assignedTeam) return
    const result = await assignProjectTeam(null)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to unassign this team.')
      return
    }
    setTeams(result.data.teams)
    setAssignedId(result.data.assignedTeam?.id ?? '')
  }

  return (
    <SectionErrorBoundary section="Workspace teams">
      {error && <p className="inline-error" role="alert">{error}</p>}
      <AssignedTeamView team={assignedTeam} projectTitle={projectTitle} onAssign={() => setAssigning(true)} onUnassign={() => void unassignTeam()} onUpdate={updateTeam} />
      {assigning && <SectionErrorBoundary section="Assign team dialog"><AssignTeamModal onClose={() => setAssigning(false)} projectTitle={projectTitle} projectCode={projectCode} onAssign={commitAssignment} /></SectionErrorBoundary>}
    </SectionErrorBoundary>
  )
}
