import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api, date, label } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'
import RequestState from '../../components/common/RequestState'
import SearchInput from '../../components/common/SearchInput'
import { TeamCreateModal, TeamDetails } from '../workspace-teams/WorkspaceTeams'

export default function GlobalTeams() {
  const teams = useResource(api.teams)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const selected = params.get('team')
  const visible = teams.data?.filter((team) => team.name.toLowerCase().includes(query.toLowerCase()) && (!status || team.availability === status)) ?? []
  return <div className="feature-page">
    <div className="page-heading"><div><h1>Teams</h1><p className="page-description">Manage student teams and Team Leaders.</p></div><button className="button button-primary" onClick={() => setCreating(true)}><Plus size={17}/> Create team</button></div>
    <RequestState {...teams} retry={teams.reload}/>
    {teams.data && <section className="panel-card"><div className="table-toolbar"><SearchInput id="team-search" value={query} onChange={setQuery} placeholder="Search teams…"/><select className="text-input" aria-label="Team availability" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All teams</option><option value="FREE">Free</option><option value="OCCUPIED">Occupied</option></select></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Team</th><th>Members</th><th>Leader</th><th>Project</th><th>Availability</th><th>Created</th></tr></thead><tbody>{visible.map((team) => <tr key={team.id}><td><button className="document-link" onClick={() => setParams({ team: team.id })}>{team.name}</button></td><td>{team.memberCount}</td><td>{team.leader?.name ?? 'Unappointed'}</td><td>{team.activeProject?.title ?? '—'}</td><td><span className={`status-pill ${team.availability === 'FREE' ? 'status-active' : 'status-occupied'}`}>{label(team.availability)}</span></td><td>{date(team.createdAt)}</td></tr>)}</tbody></table>{!visible.length && <p className="empty-state">No teams found.</p>}</div>
    </section>}
    {selected && <div className="team-detail-section"><div className="panel-heading"><h2>Team details</h2><button className="button button-secondary" onClick={() => setParams({})}>Close details</button></div><TeamDetails key={selected} teamId={selected} onChange={teams.reload}/></div>}
    {creating && <TeamCreateModal onClose={() => setCreating(false)} onSuccess={(id) => { setCreating(false); teams.reload(); if (id) setParams({ team: id }) }}/>}
  </div>
}
