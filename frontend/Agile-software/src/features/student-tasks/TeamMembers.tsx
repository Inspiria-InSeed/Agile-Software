import { useState } from 'react'
import { Search } from 'lucide-react'
import type { Team } from '../../types'
import { memberInitials, teamRows } from './teamMembersModel'
import './TeamMembers.css'

export default function TeamMembers({ team, me }: { team: Team | null; me: { id: string; email: string } }) {
  const [query, setQuery] = useState('')
  if (!team) return <p className="empty-state">No team assigned.</p>
  const rows = teamRows(team.members, me, query)

  return (
    <section className="tm">
      <div className="tm-head">
        <div>
          <h2>{team.name} <span className="tm-count">{team.members.length}</span></h2>
          <p>Your project team</p>
        </div>
        <label className="tm-search">
          <Search />
          <input type="search" aria-label="Search members" placeholder="Search members" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <table className="tm-table" aria-label="Team members">
        <thead><tr><th>Member</th><th>Role</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <div className="tm-person">
                  <span className="tm-avatar" aria-hidden="true">{memberInitials(row.name)}</span>
                  <div><b>{row.name}{row.isMe && ' (you)'}</b>{row.email && <small>{row.email}</small>}</div>
                </div>
              </td>
              <td>{row.isLeader ? <span className="tm-leader">Team leader</span> : 'Member'}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={2}>No members match your search.</td></tr>}
        </tbody>
      </table>
    </section>
  )
}
