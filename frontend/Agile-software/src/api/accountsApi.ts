// Mock account operations mimic async API responses while containing failures as ApiResult values.
import type { Account, AccountRole, AccountStatus, ApiResult } from '../types'

let accounts: Account[] = [
  { id: 'account-1', name: 'Ananya Roy', email: 'ananya.roy@inspiria.edu.in', role: 'Student', status: 'Active' },
  { id: 'account-2', name: 'Priya Das', email: 'priya.das@inspiria.edu.in', role: 'Student', status: 'Active' },
  { id: 'account-3', name: 'Soham Kundu', email: 'soham.kundu@inspiria.edu.in', role: 'Student', status: 'Active' },
  { id: 'account-4', name: 'Rahul Mehta', email: 'rahul.mehta@inspiria.edu.in', role: 'Student', status: 'Suspended' },
  { id: 'account-5', name: 'Teacher', email: 'teacher@inspiria.edu.in', role: 'Teacher', status: 'Active' },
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
      email: `${first}.${last}@inspiria.edu.in`,
      role: 'Student' as const,
      status: index === 8 ? 'Suspended' as const : 'Active' as const,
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
      status: 'Active',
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
