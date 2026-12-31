import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { api, type Project } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'

export default function WorkspaceProjectSearch() {
  const projects = useResource(api.projects)
  return <ProjectSearch projects={projects.data} error={projects.error} />
}

export function ProjectSearch({ projects, error }: { projects?: Project[]; error?: string }) {
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const matches = (projects ?? []).filter((p) =>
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
          background: 'var(--surface, white)', border: '1px solid var(--line)', borderRadius: 8, padding: 8 }}>
          {!projects && <p>{error || 'Loading projects…'}</p>}
          {projects && !matches.length && <p>No projects found</p>}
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