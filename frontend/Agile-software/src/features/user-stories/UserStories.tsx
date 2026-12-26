// Searchable story table opens a task dialog bound to the selected story.
import { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { getStories } from '../../api/storiesApi'
import ActionMenu from '../../components/common/ActionMenu'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import { workspaceLabels } from '../../config/workspaceLabels'
import CreateTaskModal from './CreateTaskModal'
import type { ProjectMetadata, UserStory } from '../../types'

export default function UserStories({ project }: { project: ProjectMetadata }) {
  const [stories, setStories] = useState<UserStory[]>([])
  const [query, setQuery] = useState('')
  const [selectedStory, setSelectedStory] = useState<UserStory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void getStories(project.id).then((result) => {
      if (!active) return
      setLoading(false)
      if (result.error || !result.data) setError(result.error ?? 'Unable to load user stories.')
      else {
        setError('')
        setStories(result.data)
      }
    })
    return () => { active = false }
  }, [project.id])

  const filteredStories = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return stories.filter((story) => `${story.key} ${story.title} ${story.description}`.toLowerCase().includes(normalized))
  }, [query, stories])

  return (
    <SectionErrorBoundary section="User stories feature">
      <section className="panel-card task-feature-card">
        <header className="panel-heading feature-list-heading">
          <div><h2>User stories</h2><p className="muted">{stories.length} stories</p></div>
          <span className="story-count-badge">{filteredStories.length}</span>
        </header>
        <div className="table-toolbar">
          <SearchInput id="stories-search" value={query} onChange={setQuery} placeholder={workspaceLabels.userStoriesSearch} />
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {loading ? <p className="empty-state" role="status">Loading user stories...</p> : (
          <SectionErrorBoundary section="User stories table">
            <div className="table-scroll">
              <table className="data-table story-data-table">
                <thead><tr><th>Key</th><th>User story title / preview</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {filteredStories.map((story) => (
                    <tr key={story.id}>
                      <td><button type="button" className="story-key-button" onClick={() => setSelectedStory(story)}>{story.key}</button></td>
                      <td>
                        <button type="button" className="story-title-button" onClick={() => setSelectedStory(story)}>
                          <strong>{story.title}</strong><small>{story.description}</small>
                        </button>
                      </td>
                      <td><SectionErrorBoundary section={`Story actions ${story.id}`}><ActionMenu label={`Story actions ${story.key}`} actions={[
                        { label: 'Create task', icon: <Plus size={15} />, onSelect: () => setSelectedStory(story) },
                      ]} /></SectionErrorBoundary></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredStories.length && <p className="empty-state roomy">{stories.length ? 'No stories match your search.' : 'No user stories are available.'}</p>}
            </div>
          </SectionErrorBoundary>
        )}
        {selectedStory && <CreateTaskModal project={project} story={selectedStory} onClose={() => setSelectedStory(null)} onCreated={() => setSelectedStory(null)} />}
      </section>
    </SectionErrorBoundary>
  )
}
