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

export interface ProjectMetadata {
  id: string
  code: string
  title: string
  description: string
  status: string
  createdAt: string
}

export interface WorkspaceUser {
  id: string
  name: string
  email: string
  role: string
}

export interface WorkspaceActivity {
  id: string
  title: string
  description: string
  dateLabel: string
  tone: 'blue' | 'gold' | 'green'
}

export interface WorkspaceContext {
  project: ProjectMetadata
  currentUser: WorkspaceUser
  activity: WorkspaceActivity[]
}

export interface UserStory {
  createdAt?: string
  id: string
  key: string
  projectId: string
  title: string
  description: string
}

export type TaskStatus = 'To do' | 'In progress' | 'In review' | 'Complete' | 'Changes requested'

export interface Sprint {
  createdAt?: string
  id: string
  projectId: string
  number: number
  name: string
  status: 'Planned' | 'Active' | 'Completed'
  startsAt: string
  endsAt: string
  goal: string
}

export interface TaskItem {
  createdAt?: string
  sprintName?: string
  priority?: string
  storyLabel?: string
  id: string
  key: string
  projectId: string
  storyId: string | null
  sprintId: string | null
  title: string
  description: string
  assigneeId: string | null
  status: TaskStatus
  dueDate?: string
}

export interface AssigneeOption {
  id: string
  name: string
  email: string
}
