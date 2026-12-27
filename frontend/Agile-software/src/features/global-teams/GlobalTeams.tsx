import { useEffect, useRef, useState } from 'react'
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
  const details = useRef<HTMLElement>(null)
  useEffect(() => {
    if (selected) details.current?.focus()
  }, [selected])
  const visible = teams.data?.filter((team) => team.name.toLowerCase().includes(query.toLowerCase()) && (!status || team.availability === status)) ?? []
  return <div className="feature-page">
    <div className="page-heading"><div><h1>Teams</h1><p className="page-description">Manage student teams and Team Leaders.</p></div><button className="button button-primary" onClick={() => setCreating(true)}><Plus size={17}/> Create team</button></div>
    <RequestState {...teams} retry={teams.reload}/>
    {teams.data && <section className="panel-card"><div className="table-toolbar"><SearchInput id="team-search" value={query} onChange={setQuery} placeholder="Search teams…"/><select className="text-input" aria-label="Team availability" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All teams</option><option value="FREE">Free</option><option value="OCCUPIED">Occupied</option></select></div>
      <div className="table-scroll">
        <table className="data-table teams-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Team</th>
              <th scope="col" role="columnheader">Members</th>
              <th scope="col" role="columnheader">Leader</th>
              <th scope="col" role="columnheader">Project</th>
              <th scope="col" role="columnheader">Availability</th>
              <th scope="col" role="columnheader">Created</th>
            </tr>
          </thead>
          <tbody role="rowgroup">{visible.map((team) =>
            <tr role="row" key={team.id}>
              <td role="cell"><button className="document-link" onClick={() => setParams({ team: team.id })}>{team.name}</button></td>
              <td role="cell" data-label="Members">{team.memberCount}</td>
              <td role="cell" data-label="Leader">{team.leader?.name ?? 'Unappointed'}</td>
              <td role="cell" data-label="Project">{team.activeProject?.title ?? '—'}</td>
              <td role="cell" data-label="Availability"><span className={`status-pill ${team.availability === 'FREE' ? 'status-active' : 'status-occupied'}`}>{label(team.availability)}</span></td>
              <td role="cell" data-label="Created">{date(team.createdAt)}</td>
            </tr>)}
          </tbody>
        </table>
      {!visible.length && <p className="empty-state">No teams found.</p>}</div>
    </section>}
    {selected && <section className="team-detail-section" ref={details} tabIndex={-1} aria-label="Team details"><div className="panel-heading"><h2>Team details</h2><button className="button button-secondary" onClick={() => setParams({})}>Close details</button></div><TeamDetails key={selected} teamId={selected} onChange={teams.reload}/></section>}
    {creating && <TeamCreateModal onClose={() => setCreating(false)} onSuccess={(id) => { setCreating(false); teams.reload(); if (id) setParams({ team: id }) }}/>}
  </div>
}
