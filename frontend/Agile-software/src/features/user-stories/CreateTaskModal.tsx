// Story-bound task creation collects project-team assignees and submits through the task API.
import { useEffect, useState } from 'react'
import { createTask, getTaskBoard } from '../../api/tasksApi'
import Modal from '../../components/common/Modal'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { AssigneeOption, ProjectMetadata, UserStory } from '../../types'

interface Props {
  project: ProjectMetadata
  story: UserStory
  onClose: () => void
  onCreated: () => void
}

export default function CreateTaskModal({ project, story, onClose, onCreated }: Props) {
  const [assignees, setAssignees] = useState<AssigneeOption[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void getTaskBoard(project.id).then((result) => {
      if (!active) return
      setLoading(false)
      if (result.error || !result.data) setError(result.error ?? 'Unable to load assignees.')
      else setAssignees(result.data.assignees)
    })
    return () => { active = false }
  }, [project.id])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await createTask({
        projectId: project.id,
        storyId: story.id,
        title: trimmedTitle,
        description: description.trim(),
        assigneeId: assigneeId || null,
      })
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to create the task.')
        return
      }
      window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
      onCreated()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Create task dialog">
      <Modal
        title="Create task"
        subtitle={`${story.key} · ${story.title}`}
        onClose={onClose}
        labelledBy="stories-create-task-title"
      >
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="stories-task-title">Task title <span className="required-mark">*</span></label>
          <input
            id="stories-task-title"
            className="text-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={160}
            autoFocus
          />

          <label className="field-label" htmlFor="stories-task-description">Description</label>
          <textarea
            id="stories-task-description"
            className="text-input task-description-input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
          />

          <label className="field-label" htmlFor="stories-task-assignee">Assignee</label>
          <select
            id="stories-task-assignee"
            className="text-input"
            value={assigneeId}
            onChange={(event) => setAssigneeId(event.target.value)}
            disabled={loading || !!error}
          >
            <option value="">Unassigned</option>
            {assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
          </select>
          {loading && <p className="muted" role="status">Loading assignees...</p>}
          {error && <p className="inline-error" role="alert">{error}</p>}

          <footer className="modal-footer">
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={!title.trim() || busy || loading}>
              {busy ? 'Creating...' : 'Create task'}
            </button>
          </footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}
