import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { api } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'

export default function ProjectSearch() {
  const projects = useResource(api.projects)
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const matches = (projects.data ?? []).filter((p) =>
    `${p.title} ${p.key}`.toLowerCase().includes(q))

  return (
    <div style={{ position: 'relative', marginLeft: 'auto' }}>
      <label>
        <Search />
        <input type="search" aria-label="Search my projects" placeholder="Search my projects"
          value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {q && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
          background: '#fff', border: '1px solid #d5deea', borderRadius: 8, padding: 8 }}>
          {!projects.data && <p>Projects not loaded yet</p>}
          {projects.data && !matches.length && <p>No projects found</p>}
          {matches.map((p) => (
            <Link key={p.id} to={'/workspace/project?project=' + p.id}
              onClick={() => setText('')} style={{ display: 'block', padding: 6 }}>
              {p.title} ({p.key})
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}