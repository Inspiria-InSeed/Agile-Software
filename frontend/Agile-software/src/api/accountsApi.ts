// Mock account operations mimic async API responses while containing failures as ApiResult values.
import { INSTITUTIONAL_EMAIL_DOMAIN } from '../config/appConfig'
import type { Account, AccountRole, AccountStatus, ApiResult } from '../types'

export const ACCOUNT_ROLE_LABELS = {
  student: 'Student',
  teacher: 'Teacher',
} as const

export const ACCOUNT_STATUS_LABELS = {
  active: 'Active',
  suspended: 'Suspended',
} as const

let accounts: Account[] = [
  { id: 'account-1', name: 'Ananya Roy', email: `ananya.roy@${INSTITUTIONAL_EMAIL_DOMAIN}`, role: ACCOUNT_ROLE_LABELS.student, status: ACCOUNT_STATUS_LABELS.active },
  { id: 'account-2', name: 'Priya Das', email: `priya.das@${INSTITUTIONAL_EMAIL_DOMAIN}`, role: ACCOUNT_ROLE_LABELS.student, status: ACCOUNT_STATUS_LABELS.active },
  { id: 'account-3', name: 'Soham Kundu', email: `soham.kundu@${INSTITUTIONAL_EMAIL_DOMAIN}`, role: ACCOUNT_ROLE_LABELS.student, status: ACCOUNT_STATUS_LABELS.active },
  { id: 'account-4', name: 'Rahul Mehta', email: `rahul.mehta@${INSTITUTIONAL_EMAIL_DOMAIN}`, role: ACCOUNT_ROLE_LABELS.student, status: ACCOUNT_STATUS_LABELS.suspended },
  { id: 'account-5', name: 'Teacher', email: `teacher@${INSTITUTIONAL_EMAIL_DOMAIN}`, role: ACCOUNT_ROLE_LABELS.teacher, status: ACCOUNT_STATUS_LABELS.active },
  ...[
    'Kavya Sen', 'Rishi Paul', 'Neha Jain', 'Arjun Dutta', 'Misha Ghosh',
    'Deep Sen', 'Kunal Thapa', 'Veda Bose', 'Ishita Roy', 'Ayan Das',
    'Shreya Pal', 'Madhur Ghosh', 'Tanvi Roy', 'Aditi Sen', 'Kabir Das',
    'Rhea Paul', 'Sana Khan', 'Dev Shah', 'Ira Bose', 'Rohan Dey',
  ].map((name, index) => {
    const [first, last] = name.toLowerCase().split(' ')
    return {
      id: `account-${index + 6}`,
      name,
      email: `${first}.${last}@${INSTITUTIONAL_EMAIL_DOMAIN}`,
      role: ACCOUNT_ROLE_LABELS.student,
      status: index === 8 ? ACCOUNT_STATUS_LABELS.suspended : ACCOUNT_STATUS_LABELS.active,
    }
  }),
]

export async function getAccounts(): Promise<ApiResult<Account[]>> {
  try {
    return { data: accounts.map((account) => ({ ...account })), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load accounts.' }
  }
}

export async function createAccount(input: Omit<Account, 'id' | 'status'>): Promise<ApiResult<Account>> {
  try {
    const account: Account = {
      ...input,
      id: crypto.randomUUID(),
      email: input.email.trim().toLowerCase(),
      status: ACCOUNT_STATUS_LABELS.active,
    }
    accounts = [account, ...accounts]
    return { data: account, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to create account.' }
  }
}

export async function updateAccount(
  id: string,
  changes: Partial<Pick<Account, 'role' | 'status'>>,
): Promise<ApiResult<Account>> {
  try {
    const account = accounts.find((item) => item.id === id)
    if (!account) return { data: null, error: 'Account was not found.' }
    const updated = { ...account, ...changes }
    accounts = accounts.map((item) => item.id === id ? updated : item)
    return { data: updated, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to update account.' }
  }
}

export type { AccountRole, AccountStatus }
