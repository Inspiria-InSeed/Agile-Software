// Confirms sprint mutations before calling the API and reports failures in the dialog.
import { useState } from 'react'
import { completeSprint, createNextSprint } from '../../api/tasksApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { Sprint } from '../../types'

interface Props {
  projectId: string
  activeSprint: Sprint | null
  onChanged: () => void
}

export default function SprintActionsMenu({ projectId, activeSprint, onChanged }: Props) {
  const [confirmation, setConfirmation] = useState<'complete' | 'next' | null>(null)
  const [goal, setGoal] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const actions = activeSprint
    ? [{ label: 'Complete sprint', onSelect: () => setConfirmation('complete') }]
    : [{ label: 'Create next sprint', onSelect: () => setConfirmation('next') }]

  async function confirmAction() {
    if (!confirmation || busy) return
    setBusy(true)
    setError('')
    try {
      const result = confirmation === 'complete' && activeSprint
        ? await completeSprint(activeSprint.id)
        : await createNextSprint(projectId, goal)
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to update sprint.')
        return
      }
      onChanged()
      setGoal('')
      setConfirmation(null)
    } finally {
      setBusy(false)
    }
  }

  const isCompleting = confirmation === 'complete'
  const modalTitle = isCompleting ? 'Complete sprint' : 'Create next sprint'
  const modalDescription = isCompleting
    ? `Complete ${activeSprint?.name ?? ''}? Tasks remain unchanged and the sprint will be kept in history.`
    : 'Create a new active sprint using the next sprint number.'

  return (
    <SectionErrorBoundary section="Sprint actions">
      <ActionMenu label="Sprint actions" actions={actions} />
      {confirmation && (
        <SectionErrorBoundary section="Sprint confirmation dialog">
          <Modal title={modalTitle} subtitle={activeSprint?.name} onClose={() => setConfirmation(null)} labelledBy="tasks-sprint-confirm-title">
            <div className="modal-body">
              <p className="muted">{modalDescription}</p>
              {!isCompleting && <><label className="field-label" htmlFor="tasks-next-sprint-goal">Sprint goal</label><textarea id="tasks-next-sprint-goal" className="text-input task-description-input" value={goal} onChange={(event) => setGoal(event.target.value)} rows={3} /></>}
              {error && <p className="inline-error" role="alert">{error}</p>}
              <footer className="modal-footer">
                <button type="button" className="button button-secondary" onClick={() => setConfirmation(null)}>Cancel</button>
                <button type="button" className="button button-primary" disabled={busy} onClick={() => void confirmAction()}>
                  {busy ? 'Saving...' : modalTitle}
                </button>
              </footer>
            </div>
          </Modal>
        </SectionErrorBoundary>
      )}
    </SectionErrorBoundary>
  )
}
