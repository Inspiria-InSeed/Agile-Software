import { useState, type FormEvent } from 'react'
import Modal from '../../components/common/Modal'
import { api, type Story } from '../../api/workspace'
import { errorMessage } from '../../components/common/useResource'

export default function AddStoryModal({ projectId, subtitle, onClose, onAdd }: { projectId: string; subtitle: string; onClose: () => void; onAdd: (story: Story) => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { onAdd(await api.createStory(projectId, title.trim(), description.trim())) }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="Add user story" subtitle={subtitle} onClose={onClose} labelledBy="add-story" busy={busy}>
    <form className="modal-body" onSubmit={(e) => void submit(e)}>
      <label>Story title *<input className="text-input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Create and manage projects"/></label>
      <label>User story<textarea className="text-input" rows={4} maxLength={10000} placeholder="As a [user], I want to [action], so that [benefit]." value={description} onChange={(e) => setDescription(e.target.value)}/></label>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="modal-footer"><button className="button button-secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="button button-primary" disabled={busy || !title.trim()}>{busy ? 'Saving…' : 'Add story'}</button></footer>
    </form>
  </Modal>
}
