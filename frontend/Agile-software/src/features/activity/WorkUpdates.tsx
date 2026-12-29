import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, BookOpen, CircleCheck, FileText, Folder, Timer, Users, X } from 'lucide-react'
import { getHistory, recent, watchHistory, withBoard, type Update } from '../../api/projectHistory'
import type { WorkspaceContext } from '../../types'
import './WorkUpdates.css'

const icons = { Project: Folder, Team: Users, Story: BookOpen, Task: CircleCheck, Sprint: Timer, Document: FileText }
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const snapshot = 'Starting snapshot'

function UpdateIcon({ category }: Pick<Update, 'category'>) {
  const Icon = icons[category]
  return <span className="work-icon" data-kind={category} aria-hidden="true"><Icon size={16} /></span>
}

function HistoryDialog({ entries, project, close }: { entries: Update[]; project: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tree = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = dialog.current!
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previous
    }
  }, [])

  const groups = new Map<string, Update[]>()
  for (const entry of entries) {
    const key = entry.at ? day.format(new Date(entry.at)) : snapshot
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(entry)
  }

  return (
    <dialog className="work-history" ref={dialog} aria-labelledby="work-heading" onCancel={close}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}>
      <div className="work-frame">
        <header>
          <div>
            <h2 id="work-heading">Work history</h2>
            <p>{project} · {entries.length} {entries.length === 1 ? 'update' : 'updates'} · Oldest first</p>
          </div>
          <button type="button" className="work-jump" onClick={() => {
            if (tree.current) tree.current.scrollTop = tree.current.scrollHeight
          }}>Latest <ArrowDown size={15} /></button>
          <button type="button" className="work-action" aria-label="Close work history" onClick={close}><X size={19} /></button>
        </header>
        <div className="work-tree" ref={tree} tabIndex={0} role="region" aria-label="Project timeline">
          {Array.from(groups, ([date, items]) => (
            <section key={date}>
              <h3>{date}</h3>
              {date === snapshot && <p>Records already present when tracking began. Their original sequence is unknown.</p>}
              <ol>
                {items.map((item) => (
                  <li key={item.id}>
                    <UpdateIcon category={item.category} />
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.detail}</p>
                      {item.actor && <small>{item.actor}</small>}
                    </div>
                    {item.at && <time dateTime={item.at}>{time.format(new Date(item.at))}</time>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  )
}

export default function WorkUpdates({ context }: { context: WorkspaceContext }) {
  const { project, currentUser: user } = context
  const [entries, setEntries] = useState<Update[] | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    function refresh() {
      if (!active) return
      try {
        setEntries(getHistory(project.id, user.role, user.id))
        setError('')
      } catch {
        setError('Unable to read work history.')
      }
    }
    async function sync() {
      const result = await withBoard(() => true, 'sync')
      if (!active) return
      refresh()
      if (result.error) setError('Could not save work history. Check browser storage.')
    }
    const unsubscribe = watchHistory(refresh, sync)
    void sync()
    return () => {
      active = false
      unsubscribe()
    }
  }, [project.id, user.id, user.role, retry])

  const preview = recent(entries ?? [])
  return (
    <section className="panel-card project-recent-activity work-updates">
      <div className="panel-heading">
        <div>
          <h2>Recent work updates</h2>
          <p className="muted">{entries ? `Latest ${preview.length} of ${entries.length}` : 'Loading history…'}</p>
        </div>
        <button type="button" className="work-action" title="View all work updates" aria-label="View all work updates"
          aria-haspopup="dialog" disabled={!entries?.length} onClick={() => setOpen(true)}>
          <ArrowUpRight size={19} />
        </button>
      </div>
      {error && <p role="alert">{error} <button type="button" onClick={() => setRetry((n) => n + 1)}>Retry</button></p>}
      {entries?.length === 0 && <p className="empty-state">No work updates yet.</p>}
      <ol className="work-preview" aria-label="Latest work updates">
        {preview.map((item) => {
          const date = item.at ? new Date(item.at) : null
          return (
            <li key={item.id}>
              <UpdateIcon category={item.category} />
              <div><strong>{item.title}</strong><small title={item.detail}>{item.detail}</small></div>
              {date ? <time dateTime={item.at}>{date.toDateString() === new Date().toDateString()
                ? time.format(date) : shortDay.format(date)}</time> : <small>Initial</small>}
            </li>
          )
        })}
      </ol>
      {open && entries && <HistoryDialog entries={entries} project={project.title} close={() => setOpen(false)} />}
    </section>
  )
}
