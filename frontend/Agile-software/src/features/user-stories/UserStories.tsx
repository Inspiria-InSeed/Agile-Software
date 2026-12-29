// Searchable story table opens a task dialog bound to the selected story.
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, CircleDot, Clock3, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { getTaskBoard, TASK_STATUS_LABELS } from '../../api/tasksApi'
import { getStories } from '../../api/storiesApi'
import ActionMenu from '../../components/common/ActionMenu'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import { workspaceLabels } from '../../config/workspaceLabels'
import CreateTaskModal from './CreateTaskModal'
import type { AssigneeOption, ProjectMetadata, TaskItem, UserStory } from '../../types'

function TaskStatus({ status }: { status: TaskItem['status'] }) {
  const Icon = status === TASK_STATUS_LABELS.complete ? Check : status === TASK_STATUS_LABELS.inProgress ? Clock3 : CircleDot
  return <span className={`task-status-pill task-status-${status.toLowerCase().replace(/\s+/g, '-')}`}><Icon size={13} />{status}</span>
}

export default function UserStories({ project }: { project: ProjectMetadata }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const preview = import.meta.env.DEV ? searchParams.get('student') : null
  const previewParams: Record<string, string> = preview ? { student: preview } : {}
  const [stories, setStories] = useState<UserStory[]>([])
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [assignees, setAssignees] = useState<AssigneeOption[]>([])
  const [query, setQuery] = useState('')
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const selectedStory = stories.find((story) => story.id === searchParams.get('storyId')) ?? null
  const [loading, setLoading] = useState(true)
  const [tasksLoading, setTasksLoading] = useState(true)
  const [error, setError] = useState('')
  const [tasksError, setTasksError] = useState('')

  useEffect(() => {
    let active = true
    void Promise.all([getStories(project.id), getTaskBoard(project.id)]).then(([storyResult, taskResult]) => {
      if (!active) return
      setLoading(false)
      setTasksLoading(false)
      if (storyResult.error || !storyResult.data) setError(storyResult.error ?? 'Unable to load user stories.')
      else {
        setError('')
        setStories(storyResult.data)
      }
      if (taskResult.data) {
        setTasksError('')
        setTasks(taskResult.data.tasks)
        setAssignees(taskResult.data.assignees)
      } else {
        setTasksError(taskResult.error ?? 'Unable to load associated tasks.')
      }
    })
    return () => { active = false }
  }, [project.id])

  const filteredStories = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return stories.filter((story) => `${story.key} ${story.title} ${story.description}`.toLowerCase().includes(normalized))
  }, [query, stories])

  function openStory(story: UserStory) {
    setSearchParams({ ...previewParams, tab: 'user-stories', storyId: story.id })
  }

  function closeStory() {
    setCreateTaskOpen(false)
    setSearchParams({ ...previewParams, tab: 'user-stories' })
  }

  function createTaskFor(story: UserStory) {
    setCreateTaskOpen(true)
    openStory(story)
  }

  const storyTasks = selectedStory ? tasks.filter((task) => task.storyId === selectedStory.id) : []
  const assigneeById = new Map(assignees.map((assignee) => [assignee.id, assignee]))

  return (
    <SectionErrorBoundary section="User stories feature">
      <section className="panel-card task-feature-card">
        {selectedStory ? (
          <>
            {/* Story detail uses a URL query key so links, refreshes, and the back action preserve the selected story. */}
            <button type="button" className="story-back-link" onClick={closeStory}><ArrowLeft size={15} />User stories</button>
            <div className="story-detail-card">
              <div className="story-detail-heading"><span className="task-key-button">{selectedStory.key}</span><button type="button" className="button button-primary" onClick={() => setCreateTaskOpen(true)}><Plus size={15} />Create task</button></div>
              <h2>{selectedStory.title}</h2>
              <p>{selectedStory.description}</p>
            </div>
            <header className="panel-heading feature-list-heading"><div><h2>Associated tasks</h2><p className="muted">{storyTasks.length} tasks</p></div></header>
            {tasksLoading ? <p className="empty-state" role="status">Loading associated tasks...</p> : tasksError ? <p className="inline-error" role="alert">{tasksError}</p> : (
              <SectionErrorBoundary section="Associated story tasks">
                <div className="table-scroll" role="region" aria-label="Tasks for selected story" tabIndex={0}>
                  <table className="data-table task-data-table">
                    <thead><tr><th>Key</th><th>Task</th><th>Assignee</th><th>Status</th></tr></thead>
                    <tbody>{storyTasks.map((task) => {
                      const assignee = task.assigneeId ? assigneeById.get(task.assigneeId) : undefined
                      return <tr key={task.id}><td data-label="Key"><span className="story-key-button">{task.key}</span></td><td data-label="Task"><strong>{task.title}</strong></td><td data-label="Assignee">{assignee?.name ?? 'Unassigned'}</td><td data-label="Status"><TaskStatus status={task.status} /></td></tr>
                    })}</tbody>
                  </table>
                  {!storyTasks.length && <p className="empty-state roomy">No tasks are associated with this story yet.</p>}
                </div>
              </SectionErrorBoundary>
            )}
          </>
        ) : (
          <>
            {/* List header and search operate on API-provided stories, and every row can open details or create its linked task. */}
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
                <div className="table-scroll" role="region" aria-label="User stories" tabIndex={0}>
                  <table className="data-table story-data-table">
                    <thead><tr><th>Key</th><th>User story</th><th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>
                      {filteredStories.map((story) => (
                        <tr key={story.id}>
                          <td data-label="Key"><button type="button" className="story-key-button" onClick={() => openStory(story)}>{story.key}</button></td>
                          <td data-label="User story"><button type="button" className="story-title-button" onClick={() => openStory(story)}><strong>{story.title}</strong><small>{story.description}</small></button></td>
                          <td data-label="Actions" className="story-row-actions">
                            <button type="button" className="button button-secondary button-compact" onClick={() => createTaskFor(story)}><Plus size={14} />Create task</button>
                            <SectionErrorBoundary section={`Story actions ${story.id}`}><ActionMenu label={`Story actions ${story.key}`} actions={[
                              { label: 'View story details', onSelect: () => openStory(story) },
                            ]} /></SectionErrorBoundary>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!filteredStories.length && <p className="empty-state roomy">{stories.length ? 'No stories match your search.' : 'No user stories are available.'}</p>}
                </div>
              </SectionErrorBoundary>
            )}
          </>
        )}
        {selectedStory && createTaskOpen && <CreateTaskModal project={project} story={selectedStory} onClose={() => setCreateTaskOpen(false)} onCreated={() => {
          void getTaskBoard(project.id).then((result) => {
            if (result.data) {
              setTasksError('')
              setTasks(result.data.tasks)
              setAssignees(result.data.assignees)
            } else setTasksError(result.error ?? 'Unable to refresh associated tasks.')
          })
        }} />}
      </section>
    </SectionErrorBoundary>
  )
}
