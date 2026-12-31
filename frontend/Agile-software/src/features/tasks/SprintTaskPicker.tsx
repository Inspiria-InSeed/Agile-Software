import { useState } from 'react'
import { LockKeyhole, Search } from 'lucide-react'
import type { sprintSelection } from './sprintSelection'
import './SprintTaskPicker.css'

interface Props {
  selection: ReturnType<typeof sprintSelection>
  disabled: boolean
  onToggle: (id: string) => void
}

export default function SprintTaskPicker({ selection, disabled, onToggle }: Props) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const { current, backlog, addTaskIds, removeTaskIds, total, overLimit } = selection
  const groups = [
    { name: 'In this sprint', tasks: current },
    { name: 'Project backlog', tasks: backlog },
  ]
  return <fieldset className="sprint-picker" disabled={disabled}>
    <legend>Sprint tasks <span aria-live="polite">{total} selected</span></legend>
    <p>Check a backlog task to add it. Uncheck a sprint task to return it to the backlog.</p>
    <label className="sprint-picker-search">
      <Search size={16} aria-hidden="true"/>
      <input type="search" aria-label="Search sprint and backlog tasks" placeholder="Search by key or title"
        value={query} onChange={(e) => setQuery(e.target.value)} />
    </label>
    <div className="sprint-picker-list">
      {groups.map(({ name, tasks }) => {
        const matches = tasks.filter((task) => (task.key + ' ' + task.title).toLowerCase().includes(search))
        return <section key={name}>
          <h3>{name} · {matches.length}</h3>
          {!matches.length && <p>{search ? 'No matching tasks.' : name === 'In this sprint'
            ? 'This sprint has no tasks.' : 'No unfinished backlog tasks.'}</p>}
          {matches.map((task) => {
            const locked = task.status === 'Complete'
            const adding = addTaskIds.includes(task.id)
            const removing = removeTaskIds.includes(task.id)
            return <label key={task.id} className="sprint-picker-row" data-changed={adding || removing}>
              <input type="checkbox" disabled={locked} checked={adding || (!!task.sprintId && !removing)}
                onChange={() => onToggle(task.id)} />
              <span><b>{task.key}</b> {task.title}</span>
              <small>{locked ? <><LockKeyhole size={13}/>Done</> : adding ? 'Add' : removing ? 'To backlog' : task.status}</small>
            </label>
          })}
        </section>
      })}
    </div>
    {overLimit ? <p role="alert" className="inline-error">Save up to 50 additions and 50 removals at a time.</p>
      : <p role="status">{addTaskIds.length} to add · {removeTaskIds.length} to return to backlog</p>}
  </fieldset>
}
