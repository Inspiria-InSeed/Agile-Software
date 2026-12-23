import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { createAccount, getAccounts, updateAccount } from '../../api/accountsApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { Account, AccountRole } from '../../types'

// Validates and submits one new account through the account API wrapper.
function CreateAccountModal({ onClose, onCreate }: { onClose: () => void; onCreate: (account: Account) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AccountRole>('Student')
  const [error, setError] = useState('')
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const result = await createAccount({ name: name.trim(), email: email.trim().toLowerCase(), role })
    if (result.error || !result.data) { setError(result.error ?? 'Unable to create account.'); return }
    onCreate(result.data)
  }
  return (
    <SectionErrorBoundary section="Create account dialog">
      <Modal title="Create account" onClose={onClose} labelledBy="settings-create-account-title">
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="settings-account-name">Full name</label>
          <input id="settings-account-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter full name" required />
          <label className="field-label" htmlFor="settings-account-email">Email address</label>
          <input id="settings-account-email" className="text-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.edu" required />
          <label className="field-label" htmlFor="settings-account-role">Account role</label>
          <select id="settings-account-role" className="text-input" value={role} onChange={(event) => setRole(event.target.value as AccountRole)}><option>Student</option><option>Teacher</option></select>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">Create account</button></footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Edits one account's role without sharing modal state with other account rows.
function ChangeAccountRoleModal({ account, onClose, onSave }: { account: Account; onClose: () => void; onSave: (account: Account) => void }) {
  const [role, setRole] = useState<AccountRole>(account.role)
  const [error, setError] = useState('')
  async function submit() {
    const result = await updateAccount(account.id, { role })
    if (result.error || !result.data) setError(result.error ?? 'Unable to update account role.')
    else onSave(result.data)
  }
  return (
    <SectionErrorBoundary section="Change account role dialog">
      <Modal title="Change account role" subtitle={account.name} onClose={onClose} labelledBy="settings-change-role-title">
        <div className="modal-body">
          <label className="field-label" htmlFor="settings-change-role-select">Account role</label>
          <select id="settings-change-role-select" className="text-input" value={role} onChange={(event) => setRole(event.target.value as AccountRole)}><option>Student</option><option>Teacher</option></select>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" onClick={() => void submit()}>Save role</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Filters, paginates, and exposes status/role actions for the current account list.
function AccountManagementTable({ accounts, onUpdate, onError, onChangeRole }: { accounts: Account[]; onUpdate: (account: Account) => void; onError: (message: string) => void; onChangeRole: (account: Account) => void }) {
  async function change(account: Account, changes: Partial<Pick<Account, 'role' | 'status'>>) {
    const result = await updateAccount(account.id, changes)
    if (result.error || !result.data) onError(result.error ?? 'Unable to update account.')
    else onUpdate(result.data)
  }
  return (
    <SectionErrorBoundary section="Account management table">
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Email address</th><th>Role</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{accounts.map((account) => <tr key={account.id}>
            <td><span className="account-name"><span className="avatar avatar-small">{account.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><strong>{account.name}</strong></span></td>
            <td>{account.email}</td>
            <td><span className="role-label">{account.role}</span></td>
            <td><span className={`status-pill ${account.status === 'Active' ? 'status-active' : 'status-suspended'}`}>{account.status}</span></td>
            <td><SectionErrorBoundary section={`Actions for ${account.name}`}><ActionMenu label={`settings-account-actions-${account.id}`} actions={[
              { label: account.status === 'Active' ? 'Suspend account' : 'Activate account', onSelect: () => void change(account, { status: account.status === 'Active' ? 'Suspended' : 'Active' }) },
              { label: 'Change account role', onSelect: () => onChangeRole(account) },
            ]} /></SectionErrorBoundary></td>
          </tr>)}</tbody>
        </table>
        {!accounts.length && <p className="empty-state roomy">No accounts match these filters.</p>}
      </div>
    </SectionErrorBoundary>
  )
}

// Owns account data and switches between the profile and account-management views.
export default function SettingsAccounts() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('All roles')
  const [status, setStatus] = useState('All statuses')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [roleAccount, setRoleAccount] = useState<Account | null>(null)
  const [activeSettingsTab, setActiveSettingsTab] = useState<'Profile' | 'Account management'>('Account management')
  const [error, setError] = useState('')
  const pageSize = 5
  useEffect(() => {
    let active = true
    void getAccounts().then((result) => {
      if (!active) return
      if (result.error) setError(result.error)
      else setAccounts(result.data ?? [])
    })
    return () => { active = false }
  }, [])
  const filtered = useMemo(() => accounts.filter((account) =>
    `${account.name} ${account.email}`.toLowerCase().includes(query.toLowerCase()) &&
    (role === 'All roles' || account.role === role) &&
    (status === 'All statuses' || account.status === status)), [accounts, query, role, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const updateAccountLocally = (account: Account) => setAccounts((current) => current.map((item) => item.id === account.id ? account : item))
  return (
    <div className="feature-page">
      <div className="page-heading"><div><p className="eyebrow">WORKSPACE PREFERENCES</p><h1>Settings</h1><p className="page-description">Manage user access and account permissions.</p></div></div>
      <div className="settings-tabs" role="tablist" aria-label="Settings sections">{(['Profile', 'Account management'] as const).map((tab) => <button type="button" className={`settings-tab${activeSettingsTab === tab ? ' active' : ''}`} role="tab" aria-selected={activeSettingsTab === tab} key={tab} onClick={() => setActiveSettingsTab(tab)}>{tab}</button>)}</div>
      {activeSettingsTab === 'Profile' ? <SectionErrorBoundary section="Profile settings tab"><section className="panel-card profile-card"><h2>Profile</h2><p className="muted">Teacher · Workspace administrator</p></section></SectionErrorBoundary> : <>
      <SectionErrorBoundary section="Account management tab"><section className="panel-card account-panel">
        <header className="panel-heading account-heading"><div><h2>Account management</h2><p className="muted">Create, search, and manage workspace accounts.</p></div><button type="button" className="button button-primary" onClick={() => setCreating(true)}><Plus size={17} />Create account</button></header>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="table-toolbar account-toolbar">
          <SearchInput id="settings-account-search" value={query} onChange={(value) => { setQuery(value); setPage(1) }} placeholder="Search by name or email..." />
          <label className="filter-control"><span>Role</span><select aria-label="Filter accounts by role" value={role} onChange={(event) => { setRole(event.target.value); setPage(1) }}><option>All roles</option><option>Student</option><option>Teacher</option></select></label>
          <label className="filter-control"><span>Status</span><select aria-label="Filter accounts by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option>All statuses</option><option>Active</option><option>Suspended</option></select></label>
        </div>
        <AccountManagementTable accounts={visible} onUpdate={updateAccountLocally} onError={setError} onChangeRole={setRoleAccount} />
        <footer className="pagination">
          <span>Showing {visible.length} of {filtered.length} accounts</span>
          <div><button type="button" className="icon-button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>{Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => <button type="button" className={`page-button${pageNumber === currentPage ? ' selected' : ''}`} aria-label={`Go to page ${pageNumber}`} aria-current={pageNumber === currentPage ? 'page' : undefined} key={pageNumber} onClick={() => setPage(pageNumber)}>{pageNumber}</button>)}<button type="button" className="icon-button" aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button></div>
        </footer>
      </section></SectionErrorBoundary>
      {creating && <CreateAccountModal onClose={() => setCreating(false)} onCreate={(account) => { setAccounts((current) => [account, ...current]); setPage(1); setCreating(false) }} />}
      {roleAccount && <ChangeAccountRoleModal account={roleAccount} onClose={() => setRoleAccount(null)} onSave={(account) => { updateAccountLocally(account); setRoleAccount(null) }} />}
      </>}
    </div>
  )
}
