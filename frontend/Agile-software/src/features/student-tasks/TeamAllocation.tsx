import { useState } from 'react';
import './TeamAllocation.css';

export type TaskStatus = 'todo' | 'in-progress' | 'done';

export interface AllocationMember {
  id: string;
  name: string;
  email: string;
  isLeader?: boolean;
}

export interface AllocationTask {
  id: string;
  code: string; // e.g. "AS-08"
  title: string;
  status: TaskStatus;
  assigneeId?: string | null;
}

interface Props {
  teamName: string;
  members: AllocationMember[];
  tasks: AllocationTask[];
  onViewTasks: () => void;
}

const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'to do' },
  { key: 'in-progress', label: 'in progress' },
  { key: 'done', label: 'done' },
];

const initials = (name: string) =>
  name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();

const ICONS = {
  tasks: 'M4 4h16v16H4z M8 12l3 3 5-6',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21a7 7 0 0 1 14 0 M16 4a4 4 0 0 1 0 7 M18 14a7 7 0 0 1 4 7',
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M5 21a7 7 0 0 1 14 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M16 16l4 4',
  chevron: 'M9 5l7 7-7 7',
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function TeamAllocation({ teamName, members, tasks, onViewTasks }: Props) {
  const [query, setQuery] = useState('');

  const memberIds = new Set(members.map((m) => m.id));
  const unassigned = tasks.filter((t) => !t.assigneeId || !memberIds.has(t.assigneeId));
  const tasksOf = (id: string) => tasks.filter((t) => t.assigneeId === id);
  // The busiest member fills the whole bar
  const maxLoad = Math.max(1, ...members.map((m) => tasksOf(m.id).length));
  const visible = members.filter((m) =>
    `${m.name} ${m.email}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const stats = [
    { icon: 'tasks' as const, tone: 'blue', value: tasks.length, label: 'Total tasks' },
    { icon: 'people' as const, tone: 'green', value: tasks.length - unassigned.length, label: 'Assigned' },
    { icon: 'person' as const, tone: 'amber', value: unassigned.length, label: 'Unassigned' },
  ];

  return (
    <section className="ta">
      <header className="ta-head">
        <div>
          <h2>{teamName} <span className="ta-count">{members.length}</span></h2>
          <p>Project task allocation</p>
        </div>
        <label className="ta-search">
          <Icon name="search" />
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search members" aria-label="Search members" />
        </label>
      </header>

      <div className="ta-stats">
        {stats.map((s) => (
          <div className="ta-stat" key={s.label}>
            <span className={`ta-icon ${s.tone}`}><Icon name={s.icon} /></span>
            <div><strong>{s.value}</strong><span>{s.label}</span></div>
          </div>
        ))}
      </div>

      <div className="ta-table" role="table">
        <div className="ta-row ta-th" role="row">
          {['Member', 'Role', 'Allocation', 'Total'].map((h) => (
            <span role="columnheader" key={h}>{h}</span>
          ))}
        </div>
        {visible.map((m) => {
          const own = tasksOf(m.id);
          const groups = STATUSES
            .map((s) => ({ ...s, count: own.filter((t) => t.status === s.key).length }))
            .filter((g) => g.count > 0);
          return (
            <div className="ta-row" role="row" key={m.id}>
              <div className="ta-member" role="cell">
                <span className={`ta-avatar c${members.indexOf(m) % 5}`}>{initials(m.name)}</span>
                <div><strong>{m.name}</strong><span>{m.email}</span></div>
              </div>
              <div role="cell">
                {m.isLeader ? <span className="ta-leader">Team leader</span> : 'Member'}
              </div>
              <div role="cell">
                <div className="ta-bar">
                  {groups.map((g) => (
                    <i key={g.key} className={g.key} style={{ width: `${(g.count / maxLoad) * 100}%` }} />
                  ))}
                </div>
                <small>{groups.map((g) => `${g.count} ${g.label}`).join(' · ') || 'No tasks'}</small>
              </div>
              <div className="ta-total" role="cell">
                <b>{own.length}</b> {own.length === 1 ? 'task' : 'tasks'}
              </div>
            </div>
          );
        })}
        {visible.length === 0 && <p className="ta-empty">No members match your search.</p>}
      </div>

      {unassigned.length > 0 && (
        <div className="ta-banner">
          <div>
            <h3>{unassigned.length} {unassigned.length === 1 ? 'task needs' : 'tasks need'} an assignee</h3>
            {unassigned.map((t) => <p key={t.id}>{t.code} · {t.title}</p>)}
          </div>
          <button type="button" onClick={onViewTasks}>View tasks <Icon name="chevron" /></button>
        </div>
      )}
    </section>
  );
}
