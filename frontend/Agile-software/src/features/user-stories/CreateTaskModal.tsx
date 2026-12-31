import { useState } from 'react'
import { label, priorities, type Person, type Priority } from '../../api/workspace'
import { createTask, moveTaskTo } from '../../api/tasksApi'
import Modal from '../../components/common/Modal'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { ProjectMetadata, Sprint, UserStory } from '../../types'

interface Props {
  project: ProjectMetadata
  members: Person[]
  story: UserStory
  onClose: () => void
  sprints: Sprint[]
  onCreated: (warning: string) => void
}

export default function CreateTaskModal({ project, story, members, sprints, onClose, onCreated }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [points, setPoints] = useState('')
  const [priority, setPriority] = useState<Priority>('MEDIUM')
  const [assigneeId, setAssigneeId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
        assigneeId: assigneeId || undefined,
        priority,
        storyPoints: points === '' ? undefined : Number(points),
        description: description.trim(),
      })
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to create the task.')
        return
      }
      let warning = ''
      if (sprintId) {
        try {
          await moveTaskTo(result.data, sprintId)
        } catch {
          warning = result.data.key + ' was created. Sprint placement could not be confirmed. Check Tasks before retrying the move.'
        }
      }
      window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
      onCreated(warning)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Create task dialog">
      <Modal busy={busy}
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
            maxLength={200}
            autoFocus
          />

          <label className="field-label" htmlFor="stories-task-description">Description</label>
          <textarea
            id="stories-task-description"
            className="text-input task-description-input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3} maxLength={10000}
          />

          <label className="field-label" htmlFor="new-assignee">Assignee</label>
          <select id="new-assignee" className="text-input" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Unassigned · available to claim</option>
            {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
          <label className="field-label" htmlFor="new-sprint">Sprint</label>
          <select id="new-sprint" className="text-input" value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
            <option value="">Project backlog</option>
            {sprints.filter((sprint) => sprint.status !== 'Completed').map((sprint) =>
              <option key={sprint.id} value={sprint.id}>{sprint.name} · {sprint.status}</option>)}
          </select>
          <label className="field-label" htmlFor="new-priority">Priority</label>
          <select id="new-priority" className="text-input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {priorities.map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </select>
          <label className="field-label" htmlFor="new-points">Story points (optional)</label>
          <input id="new-points" className="text-input" type="number" min={0} max={100} step={1}
            value={points} placeholder="0–100" onChange={(e) => setPoints(e.target.value)} />
          {error && <p className="inline-error" role="alert">{error}</p>}

          <footer className="modal-footer">
            <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={!title.trim() || busy}>
              {busy ? 'Creating...' : 'Create task'}
            </button>
          </footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}
