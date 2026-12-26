// Seeded team/student data and async helpers keep team workflows isolated from page rendering.
import { INSTITUTIONAL_EMAIL_DOMAIN } from '../config/appConfig'
import type { ApiResult, Team, TeamMember } from '../types'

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

const members: TeamMember[] = studentNames.map((name, index) => {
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

let teams: Team[] = [
  { id: 'team-alpha', name: 'Team Alpha', status: TEAM_STATUS_LABELS.occupied, members: membersForRange(0, 5, 'student-1') },
  { id: 'team-beta', name: 'Team Beta', status: TEAM_STATUS_LABELS.occupied, members: membersForRange(5, 9, 'student-6') },
  { id: 'team-gamma', name: 'Team Gamma', status: TEAM_STATUS_LABELS.free, members: membersForRange(9, 14) },
  { id: 'team-delta', name: 'Team Delta', status: TEAM_STATUS_LABELS.free, members: membersForRange(14, 17) },
]

let assignedProjectTeamId: string | null = 'team-alpha'

function copyTeams() {
  return teams.map((team) => ({ ...team, members: [...team.members] }))
}

export async function getTeams(): Promise<ApiResult<Team[]>> {
  try {
    return { data: copyTeams(), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load teams.' }
  }
}

export async function getStudents(): Promise<ApiResult<TeamMember[]>> {
  try {
    return { data: members.map((member) => ({ ...member })), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load students.' }
  }
}

export async function getProjectTeamAssignment(): Promise<ApiResult<{ assignedTeam: Team | null; teams: Team[] }>> {
  try {
    const assignedTeam = teams.find((team) => team.id === assignedProjectTeamId) ?? null
    return { data: { assignedTeam: assignedTeam ? { ...assignedTeam, members: [...assignedTeam.members] } : null, teams: copyTeams() }, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load project team assignment.' }
  }
}

export async function assignProjectTeam(teamId: string | null): Promise<ApiResult<{ assignedTeam: Team | null; teams: Team[] }>> {
  try {
    const nextTeam = teamId ? teams.find((team) => team.id === teamId) : null
    if (teamId && !nextTeam) return { data: null, error: 'The selected team was not found.' }
    if (assignedProjectTeamId && assignedProjectTeamId !== teamId) {
      teams = teams.map((team) => team.id === assignedProjectTeamId ? { ...team, status: TEAM_STATUS_LABELS.free } : team)
    }
    if (nextTeam) {
      teams = teams.map((team) => team.id === nextTeam.id ? { ...team, status: TEAM_STATUS_LABELS.occupied } : team)
    }
    assignedProjectTeamId = teamId
    const assignedTeam = teamId ? teams.find((team) => team.id === teamId) ?? null : null
    return { data: { assignedTeam: assignedTeam ? { ...assignedTeam, members: [...assignedTeam.members] } : null, teams: copyTeams() }, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to assign this team.' }
  }
}

export async function createTeam(name: string, selected: TeamMember[]): Promise<ApiResult<Team>> {
  try {
    const team: Team = {
      id: crypto.randomUUID(),
      name: name.trim(),
      status: TEAM_STATUS_LABELS.free,
      members: Array.from(new Map(selected.map((member) => [member.id, member])).values()),
    }
    teams = [...teams, team]
    return { data: team, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to create team.' }
  }
}

export async function saveTeam(team: Team): Promise<ApiResult<Team>> {
  try {
    teams = teams.map((item) => item.id === team.id ? team : item)
    return { data: team, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to update team.' }
  }
}
