// One demo project. These records are also the starting point for older local boards.
import { INSTITUTIONAL_EMAIL_DOMAIN } from '../config/appConfig'
import type { Documentation, ProjectMetadata, Sprint, TaskItem, Team, TeamMember } from '../types'

export const project: ProjectMetadata = {
  id: 'agile-software',
  code: 'AS',
  title: 'Agile Software',
  description: 'Student project workspace',
  status: 'In progress',
  createdAt: '2026-12-21',
}

export const TEAM_STATUS_LABELS = {
  free: 'Free',
  occupied: 'Occupied',
} as const

const studentNames = [
  'Ananya Roy', 'Priya Das', 'Soham Kundu', 'Kavya Sen', 'Rishi Paul',
  'Rahul Mehta', 'Neha Jain', 'Arjun Dutta', 'Misha Ghosh', 'Deep Sen',
  'Kunal Thapa', 'Veda Bose', 'Ishita Roy', 'Ayan Das', 'Shreya Pal',
  'Madhur Ghosh', 'Tanvi Roy', 'Aditi Sen', 'Kabir Das', 'Rhea Paul',
  'Sana Khan', 'Dev Shah', 'Ira Bose', 'Rohan Dey',
]

export const members: TeamMember[] = studentNames.map((name, index) => {
  const [first, last] = name.toLowerCase().split(' ')
  return {
    id: `student-${index + 1}`,
    name,
    email: `${first}.${last}@${INSTITUTIONAL_EMAIL_DOMAIN}`,
    avatar: name.split(' ').map((part) => part[0]).join(''),
    joinedAt: '21 Dec 2026',
  }
})

function membersForRange(start: number, end: number, leaderId?: string) {
  return members.slice(start, end).map((member) => ({ ...member, isLeader: member.id === leaderId }))
}

export const initialTeams: Team[] = [
  { id: 'team-alpha', name: 'Team Alpha', status: TEAM_STATUS_LABELS.occupied, members: membersForRange(0, 5, 'student-1') },
  { id: 'team-beta', name: 'Team Beta', status: TEAM_STATUS_LABELS.occupied, members: membersForRange(5, 9, 'student-6') },
  { id: 'team-gamma', name: 'Team Gamma', status: TEAM_STATUS_LABELS.free, members: membersForRange(9, 14) },
  { id: 'team-delta', name: 'Team Delta', status: TEAM_STATUS_LABELS.free, members: membersForRange(14, 17) },
]

export const initialDocuments: Documentation[] = [
  { id: 'doc-1', title: 'Project Requirements.pdf', project: 'Agile Software', addedBy: 'Ananya Roy', uploadedAt: '21 Dec 2026', files: ['Project Requirements.pdf'] },
  { id: 'doc-2', title: 'Sprint Plan.docx', project: 'Agile Software', addedBy: 'Priya Das', uploadedAt: '22 Dec 2026', files: ['Sprint Plan.docx'] },
  { id: 'doc-3', title: 'UI Wireframes.pdf', project: 'Agile Software', addedBy: 'Soham Kundu', uploadedAt: '23 Dec 2026', files: ['UI Wireframes.pdf'] },
]

export const TASK_STATUS_LABELS = {
  todo: 'To do',
  inProgress: 'In progress',
  inReview: 'In review',
  complete: 'Complete',
  changesRequested: 'Changes requested',
} as const

export const SPRINT_STATUS_LABELS = {
  planned: 'Planned',
  active: 'Active',
  completed: 'Completed',
} as const

export const boardFixture: { tasks: TaskItem[]; sprints: Sprint[] } = {
  sprints: [
    {
      id: 'sprint-1',
      projectId: 'agile-software',
      number: 1,
      name: 'Sprint 1',
      status: SPRINT_STATUS_LABELS.active,
      startsAt: '2026-12-21',
      endsAt: '2027-01-04',
      goal: 'Deliver the first team workspace capabilities.',
    },
  ],
  tasks: [
    { id: 'task-5', key: 'AS-05', dueDate: '2026-12-29', projectId: 'agile-software', storyId: 'story-2', sprintId: 'sprint-1', title: 'Design teacher workspace', description: 'Design the teacher workspace with project creation, team availability and registered student count.', assigneeId: 'student-2', status: TASK_STATUS_LABELS.inProgress },
    { id: 'task-9', key: 'AS-09', dueDate: '2026-12-31', projectId: 'agile-software', storyId: 'story-3', sprintId: 'sprint-1', title: 'Prepare demo wireframes', description: 'Prepare the wireframes for the demo.', assigneeId: 'student-2', status: TASK_STATUS_LABELS.todo },
    { id: 'task-8', key: 'AS-08', dueDate: '2026-12-30', projectId: 'agile-software', storyId: 'story-1', sprintId: 'sprint-1', title: 'Prepare demo assets', description: 'Prepare sample screens and assets required for the product demo.', assigneeId: null, status: TASK_STATUS_LABELS.todo },
    { id: 'task-10', key: 'AS-10', dueDate: '2026-12-31', projectId: 'agile-software', storyId: 'story-3', sprintId: 'sprint-1', title: 'Write test checklist', description: 'List the checks to run before the demo.', assigneeId: null, status: TASK_STATUS_LABELS.todo },
  ],
}
