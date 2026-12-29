import { useState } from 'react'
import { createTask } from '../../api/tasksApi'
import Modal from '../../components/common/Modal'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { ProjectMetadata, UserStory } from '../../types'

interface Props {
  project: ProjectMetadata
  story: UserStory
  onClose: () => void
  onCreated: () => void
}

export default function CreateTaskModal({ project, story, onClose, onCreated }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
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
        description: description.trim(),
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

          <p className="muted">Team members can claim this task after you create it.</p>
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
