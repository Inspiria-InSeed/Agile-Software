import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { ACCOUNT_ROLE_LABELS, ACCOUNT_STATUS_LABELS, createAccount, getAccounts, updateAccount } from '../../api/accountsApi'
import { getWorkspaceContext } from '../../api/workspaceApi'
import { INSTITUTIONAL_EMAIL_DOMAIN } from '../../config/appConfig'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { Account, AccountRole, AccountStatus, WorkspaceUser } from '../../types'

// Validates and submits one new account through the account API wrapper.
function CreateAccountModal({ onClose, onCreate }: { onClose: () => void; onCreate: (account: Account) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AccountRole>(ACCOUNT_ROLE_LABELS.student)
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
          <input id="settings-account-email" className="text-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={`name@${INSTITUTIONAL_EMAIL_DOMAIN}`} required />
          <label className="field-label" htmlFor="settings-account-role">Account role</label>
          <select id="settings-account-role" className="text-input" value={role} onChange={(event) => setRole(event.target.value as AccountRole)}>{Object.values(ACCOUNT_ROLE_LABELS).map((option) => <option key={option}>{option}</option>)}</select>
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
          <select id="settings-change-role-select" className="text-input" value={role} onChange={(event) => setRole(event.target.value as AccountRole)}>{Object.values(ACCOUNT_ROLE_LABELS).map((option) => <option key={option}>{option}</option>)}</select>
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
      <div className="table-scroll" role="region" aria-label="Accounts" tabIndex={0}>
        <table className="data-table account-data-table">
          <thead><tr><th>Name</th><th>Email address</th><th>Role</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{accounts.map((account) => <tr key={account.id}>
            <td data-label="Name"><span className="account-name"><span className="avatar avatar-small">{account.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><strong>{account.name}</strong></span></td>
            <td data-label="Email address">{account.email}</td>
            <td data-label="Role"><span className="role-label">{account.role}</span></td>
            <td data-label="Status"><span className={`status-pill ${account.status === ACCOUNT_STATUS_LABELS.active ? 'status-active' : 'status-suspended'}`}>{account.status}</span></td>
            <td data-label="Actions"><SectionErrorBoundary section={`Actions for ${account.name}`}><ActionMenu label={`settings-account-actions-${account.id}`} actions={[
              { label: account.status === ACCOUNT_STATUS_LABELS.active ? 'Suspend account' : 'Activate account', onSelect: () => void change(account, { status: account.status === ACCOUNT_STATUS_LABELS.active ? ACCOUNT_STATUS_LABELS.suspended : ACCOUNT_STATUS_LABELS.active }) },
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
  const [role, setRole] = useState<AccountRole | ''>('')
  const [status, setStatus] = useState<AccountStatus | ''>('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [roleAccount, setRoleAccount] = useState<Account | null>(null)
  const [activeSettingsTab, setActiveSettingsTab] = useState<'Profile' | 'Account management'>('Account management')
  const [profile, setProfile] = useState<WorkspaceUser | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileError, setProfileError] = useState('')
  const [error, setError] = useState('')
  const pageSize = 5
  const canManage = profile?.role === 'Teacher'
  useEffect(() => {
    if (!canManage) return
    let active = true
    void getAccounts().then((result) => {
      if (!active) return
      if (result.error) setError(result.error)
      else setAccounts(result.data ?? [])
    })
    return () => { active = false }
  }, [canManage])
  useEffect(() => {
    let active = true
    void getWorkspaceContext().then((result) => {
      if (!active) return
      if (result.error || !result.data) setProfileError(result.error ?? 'Unable to load profile.')
      else setProfile(result.data.currentUser)
      setProfileLoading(false)
    }).catch((reason: unknown) => {
      if (!active) return
      setProfileError(reason instanceof Error ? reason.message : 'Unable to load profile.')
      setProfileLoading(false)
    })
    return () => { active = false }
  }, [])
  const roleOptions = useMemo(() => Array.from(new Set(accounts.map((account) => account.role))), [accounts])
  const statusOptions = useMemo(() => Array.from(new Set(accounts.map((account) => account.status))), [accounts])
  const filtered = useMemo(() => accounts.filter((account) =>
    `${account.name} ${account.email}`.toLowerCase().includes(query.toLowerCase()) &&
    (!role || account.role === role) &&
    (!status || account.status === status)), [accounts, query, role, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const updateAccountLocally = (account: Account) => setAccounts((current) => current.map((item) => item.id === account.id ? account : item))
  return (
    <div className="feature-page">
      <div className="page-heading"><div><p className="eyebrow">WORKSPACE PREFERENCES</p><h1>Settings</h1><p className="page-description">{canManage ? 'Manage user access and account permissions.' : 'Your profile'}</p></div></div>
      {canManage && <div className="settings-tabs" role="tablist" aria-label="Settings sections">{(['Profile', 'Account management'] as const).map((tab) => <button type="button" className={`settings-tab${activeSettingsTab === tab ? ' active' : ''}`} role="tab" aria-selected={activeSettingsTab === tab} key={tab} onClick={() => setActiveSettingsTab(tab)}>{tab}</button>)}</div>}
      {!canManage || activeSettingsTab === 'Profile' ? <SectionErrorBoundary section="Profile settings tab"><section className="panel-card profile-card"><h2>Profile</h2>{profileLoading ? <p className="muted" role="status">Loading profile...</p> : profileError ? <p className="inline-error" role="alert">{profileError}</p> : profile && <><p className="muted">{profile.name} · {profile.role}</p><p>{profile.email}</p></>}</section></SectionErrorBoundary> : <>
      <SectionErrorBoundary section="Account management tab"><section className="panel-card account-panel">
        <header className="panel-heading account-heading"><div><h2>Account management</h2><p className="muted">Create, search, and manage workspace accounts.</p></div><button type="button" className="button button-primary" onClick={() => setCreating(true)}><Plus size={17} />Create account</button></header>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="table-toolbar account-toolbar">
          <SearchInput id="settings-account-search" value={query} onChange={(value) => { setQuery(value); setPage(1) }} placeholder="Search by name or email..." />
          <label className="filter-control"><span>Role</span><select aria-label="Filter accounts by role" value={role} onChange={(event) => { setRole(event.target.value as AccountRole | ''); setPage(1) }}><option value="">All roles</option>{roleOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
          <label className="filter-control"><span>Status</span><select aria-label="Filter accounts by status" value={status} onChange={(event) => { setStatus(event.target.value as AccountStatus | ''); setPage(1) }}><option value="">All statuses</option>{statusOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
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
