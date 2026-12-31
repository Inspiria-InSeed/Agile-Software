import { useState } from 'react'
import type { Completion, Person } from '../../api/workspace'
import Modal from '../../components/common/Modal'
import type { Sprint, TaskItem } from '../../types'

interface Controls {
  busy: boolean
  onClose: () => void
}

function Footer({ busy, onClose, action, disabled }: Controls & { action: string; disabled?: boolean }) {
  return <footer className="modal-footer">
    <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
    <button type="submit" className="button button-primary" disabled={busy || disabled}>{busy ? 'Saving…' : action}</button>
  </footer>
}

export function AssignmentDialog({ task, members, current, onSave, ...controls }: Controls & {
  task: TaskItem
  members: Person[]
  current?: string
  onSave: (id: string) => void
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')
  const matches = members.filter((member) => member.name.toLowerCase().includes(search.trim().toLowerCase()))
  const action = task.assigneeId ? 'Reassign task' : 'Assign task'
  const valid = matches.some(({ id }) => id === selected && id !== task.assigneeId)
  return <Modal {...controls} title={action} subtitle={task.key + ' · ' + task.title}
    labelledBy="assign-task-title" className="move-task-modal">
    <form className="modal-body" onSubmit={(e) => { e.preventDefault(); if (valid) onSave(selected) }}>
      <p className="move-current">Current assignee <strong>{current ?? 'Unassigned'}</strong></p>
      <label className="field-label" htmlFor="member-search">Search team members</label>
      <input id="member-search" type="search" className="text-input" value={search} onChange={(e) => setSearch(e.target.value)} />
      <fieldset className="move-options" disabled={controls.busy}>
        <legend>Assign to</legend>
        {matches.map(({ id, name }) => <label key={id} className={selected === id ? 'selected' : ''}>
          <input type="radio" name="assignee" checked={selected === id} disabled={id === task.assigneeId} onChange={() => setSelected(id)} />
          {name}{id === task.assigneeId && ' (current)'}
        </label>)}
        {!matches.length && <p>No matching active members.</p>}
      </fieldset>
      <Footer {...controls} action={action} disabled={!valid} />
    </form>
  </Modal>
}

export function CompleteSprintDialog({ sprint, tasks, plans, onSave, ...controls }: Controls & {
  sprint: Sprint
  tasks: TaskItem[]
  plans: Sprint[]
  onSave: (choice: Completion) => void
}) {
  const [destination, setDestination] = useState('')
  const pending = tasks.filter((task) => task.status !== 'Complete')
  function finish() {
    if (!pending.length) onSave({})
    else if (destination === 'backlog') onSave({ destination: 'BACKLOG' })
    else if (plans.some((plan) => plan.id === destination)) onSave({ destination: 'SPRINT', targetSprintId: destination })
  }
  return <Modal {...controls} title="Complete sprint" subtitle={sprint.name}
    labelledBy="complete-sprint-title" className="move-task-modal">
    <form className="modal-body" onSubmit={(e) => { e.preventDefault(); finish() }}>
      <p>{tasks.length - pending.length} of {tasks.length} tasks done. Completing this sprint closes it permanently.</p>
      {pending.length > 0 && <>
        <details>
          <summary>{pending.length} unfinished</summary>
          <ul>{pending.map((task) => <li key={task.id}>{task.key} · {task.title}</li>)}</ul>
        </details>
        <label className="field-label" htmlFor="carry-over">Move unfinished tasks to</label>
        <select id="carry-over" className="text-input" value={destination} required onChange={(e) => setDestination(e.target.value)}>
          <option value="" disabled>Choose a destination</option>
          <option value="backlog">Project backlog</option>
          {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select>
      </>}
      <Footer {...controls} action="Complete sprint" disabled={!!pending.length && !destination} />
    </form>
  </Modal>
}
