import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { api, initial, label, type Account } from '../../api/workspace'
import { getSession } from '../../api/auth'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { errorMessage, useResource } from '../../components/common/useResource'
import ActionMenu from '../../components/common/ActionMenu'

function CreateAccountModal({ onClose, onSave }: { onClose: () => void; onSave: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Account['globalRole']>('STUDENT')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { await api.createAccount({ name: name.trim(), email: email.trim().toLowerCase(), globalRole: role, password }); onSave() }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="Create account" labelledBy="create-account" onClose={onClose} busy={busy}><form className="modal-body" onSubmit={(e) => void submit(e)}>
    <label>Full name *<input className="text-input" maxLength={120} required value={name} onChange={(e) => setName(e.target.value)}/></label>
    <label>Email address *<input className="text-input" type="email" maxLength={255} required value={email} onChange={(e) => setEmail(e.target.value)}/></label>
    <label>Account role<select className="text-input" value={role} onChange={(e) => setRole(e.target.value as Account['globalRole'])}><option value="STUDENT">Student</option><option value="TEACHER">Teacher</option></select></label>
    <label>Initial password *<input className="text-input" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)}/></label>
    <p className="muted">Use at least 12 characters. Share initial credentials privately with the account owner.</p>
    {error && <p className="inline-error" role="alert">{error}</p>}
    <footer className="modal-footer"><button className="button button-secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || !name.trim() || !email.trim() || password.length < 12}>{busy ? 'Creating…' : 'Create account'}</button></footer>
  </form></Modal>
}

export default function SettingsAccounts() {
  const user = getSession()?.user
  if (!user) return null
  if (user.globalRole === 'TEACHER') return <AccountDirectory />
  return <section className="panel-card profile-card"><h2>Profile</h2>
    <p>{user.name} · {label(user.globalRole)}</p><p>{user.email}</p>
  </section>
}

function AccountDirectory() {
  const accounts = useResource(api.accounts)
  const me = getSession()?.user
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState<'accounts' | 'profile'>('accounts')
  const [creating, setCreating] = useState(false)
  const [change, setChange] = useState<{ account: Account; role?: Account['globalRole']; status?: Account['status'] } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = accounts.data?.filter((account) => `${account.name} ${account.email}`.toLowerCase().includes(query.toLowerCase()) && (!role || account.globalRole === role) && (!status || account.status === status)) ?? []
  const pages = Math.max(1, Math.ceil(shown.length / 20))
  const currentPage = Math.min(page, pages)
  async function save() {
    if (!change || busy) return
    setBusy(true); setError('')
    try {
      if (change.role) await api.updateRole(change.account.id, change.role)
      if (change.status) await api.updateStatus(change.account.id, change.status)
      setChange(null); accounts.reload()
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <div className="feature-page">
    <div className="page-heading"><h1>Settings</h1></div>
    <div className="settings-tabs"><button aria-pressed={tab === 'profile'} className={`settings-tab${tab === 'profile' ? ' active' : ''}`} onClick={() => setTab('profile')}>Profile</button><button aria-pressed={tab === 'accounts'} className={`settings-tab${tab === 'accounts' ? ' active' : ''}`} onClick={() => setTab('accounts')}>Account management</button></div>
    {tab === 'profile' ? <section className="panel-card"><h2>{me?.name}</h2><p>{me?.email}</p><p>{me?.globalRole ? label(me.globalRole) : ''} · {me?.status ? label(me.status) : ''}</p></section> : <section className="panel-card">
      <div className="panel-heading"><h2>Account management</h2><button className="button button-primary" onClick={() => setCreating(true)}><Plus size={17}/> Create account</button></div>
      <div className="table-toolbar"><SearchInput id="account-search" value={query} onChange={(value) => { setQuery(value); setPage(1) }} placeholder="Search by name or email…"/>
        <select className="text-input" aria-label="Filter by role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1) }}><option value="">All roles</option><option value="STUDENT">Student</option><option value="TEACHER">Teacher</option></select>
        <select className="text-input" aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option></select>
      </div>
      <RequestState {...accounts} retry={accounts.reload}/>
      {accounts.data && <><div className="table-scroll">
        <table className="data-table accounts-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Name</th>
              <th scope="col" role="columnheader">Email</th>
              <th scope="col" role="columnheader">Role</th>
              <th scope="col" role="columnheader">Status</th>
              <th scope="col" role="columnheader">Actions</th>
            </tr>
          </thead>
          <tbody role="rowgroup">{shown.slice((currentPage - 1) * 20, currentPage * 20).map((account) =>
            <tr role="row" key={account.id}>
              <td role="cell"><span className="account-name"><span className="avatar avatar-small">{initial(account.name)}</span><strong>{account.name}</strong></span></td>
              <td role="cell" data-label="Email">{account.email}</td>
              <td role="cell" data-label="Role">{label(account.globalRole)}</td>
              <td role="cell" data-label="Status"><span className={`status-pill ${account.status === 'ACTIVE' ? 'status-active' : account.status === 'SUSPENDED' ? 'status-suspended' : ''}`}>{label(account.status)}</span></td>
              <td role="cell">{account.id !== me?.id && <ActionMenu label={`Actions for ${account.name}`} actions={[
              { label: account.status === 'ACTIVE' ? 'Suspend account' : 'Activate account', onSelect: () => { setError(''); setChange({ account, status: account.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }) } },
              { label: account.globalRole === 'TEACHER' ? 'Change to student' : 'Change to teacher', onSelect: () => { setError(''); setChange({ account, role: account.globalRole === 'TEACHER' ? 'STUDENT' : 'TEACHER' }) } },
              ]}/>}</td>
            </tr>)}
          </tbody>
        </table>
      {!shown.length && <p className="empty-state">No accounts found.</p>}</div>
      <footer className="pagination"><span>{shown.length} accounts · Page {currentPage} of {pages}</span><div><button className="button button-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><button className="button button-secondary" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button></div></footer></>}
    </section>}
    {creating && <CreateAccountModal onClose={() => setCreating(false)} onSave={() => { setCreating(false); accounts.reload() }}/>}
    {change && <Modal title={change.role ? 'Change account role' : 'Change account status'} labelledBy="change-account" onClose={() => setChange(null)} busy={busy}><div className="modal-body"><p>Change {change.account.name}'s {change.role ? 'role' : 'status'} to <strong>{label(change.role ?? change.status ?? '')}</strong>?</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="modal-footer"><button className="button button-secondary" disabled={busy} onClick={() => setChange(null)}>Cancel</button><button className="button button-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Confirm'}</button></footer></div></Modal>}
  </div>
}
