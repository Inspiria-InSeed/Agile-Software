import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, BookOpen, CircleCheck, FileText, Folder, Timer, Users, X } from 'lucide-react'
import { recent, type Update } from '../../api/projectHistory'
import { useResource } from '../../components/common/useResource'
import RequestState from '../../components/common/RequestState'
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

function HistoryDialog({ loadHistory, project, close }: { loadHistory: () => Promise<Update[]>; project: string; close: () => void }) {
  const history = useResource(loadHistory)
  const entries = history.data ?? []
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
            <p>{project} · {history.data && entries.length + ' updates · '}Oldest first</p>
          </div>
          <button type="button" className="work-jump" onClick={() => {
            if (tree.current) tree.current.scrollTop = tree.current.scrollHeight
          }}>Latest <ArrowDown size={15} /></button>
          <button type="button" className="work-action" aria-label="Close work history" onClick={close}><X size={19} /></button>
        </header>
        <div className="work-tree" ref={tree} tabIndex={0} role="region" aria-label="Project timeline">
          <RequestState {...history} retry={history.reload} />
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

export default function WorkUpdates({ project, entries, loadHistory }: { project: string; entries: Update[]; loadHistory: () => Promise<Update[]> }) {
  const [open, setOpen] = useState(false)
  const preview = recent(entries)
  return (
    <section className="panel-card project-recent-activity work-updates">
      <div className="panel-heading">
        <div>
          <h2>Recent work updates</h2>
          <p className="muted">{entries ? `Latest ${preview.length}` : 'Loading history…'}</p>
        </div>
        <button type="button" className="work-action" title="View all work updates" aria-label="View all work updates"
          aria-haspopup="dialog" disabled={!entries?.length} onClick={() => setOpen(true)}>
          <ArrowUpRight size={19} />
        </button>
      </div>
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
      {open && entries && <HistoryDialog loadHistory={loadHistory} project={project} close={() => setOpen(false)} />}
    </section>
  )
}
