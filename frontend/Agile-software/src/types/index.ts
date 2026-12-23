// Shared data contracts keep API results and feature components aligned.
export interface ApiResult<T> {
  data: T | null
  error: string | null
}

export interface TeamMember {
  id: string
  name: string
  email: string
  avatar: string
  isLeader?: boolean
  joinedAt?: string
}

export interface Team {
  id: string
  name: string
  status: 'Free' | 'Occupied'
  members: TeamMember[]
}

export interface Documentation {
  id: string
  title: string
  project: string
  addedBy: string
  uploadedAt: string
  files: string[]
}

export type AccountRole = 'Teacher' | 'Student'
export type AccountStatus = 'Active' | 'Suspended'

export interface Account {
  id: string
  name: string
  email: string
  role: AccountRole
  status: AccountStatus
}
