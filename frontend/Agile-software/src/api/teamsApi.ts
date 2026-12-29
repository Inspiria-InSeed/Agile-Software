// Team state and the corresponding project updates are committed together.
import { members, TEAM_STATUS_LABELS } from './demoData'
import { readBoard, withBoard } from './projectHistory'
import type { ApiResult, Team, TeamMember } from '../types'

export { TEAM_STATUS_LABELS }

export async function getTeams(): Promise<ApiResult<Team[]>> {
  try {
    return { data: readBoard().teams, error: null }
  } catch {
    return { data: null, error: 'Unable to load teams.' }
  }
}

export async function getStudents(): Promise<ApiResult<TeamMember[]>> {
  return { data: members.map((member) => ({ ...member })), error: null }
}

export async function getProjectTeamAssignment(): Promise<ApiResult<{ assignedTeam: Team | null; teams: Team[] }>> {
  try {
    const { teams, teamId } = readBoard()
    return { data: { assignedTeam: teams.find((team) => team.id === teamId) ?? null, teams }, error: null }
  } catch {
    return { data: null, error: 'Unable to load project team.' }
  }
}

export async function assignProjectTeam(teamId: string | null): Promise<ApiResult<{ assignedTeam: Team | null; teams: Team[] }>> {
  return withBoard((board) => {
    const next = board.teams.find((team) => team.id === teamId) ?? null
    if (teamId && !next) throw new Error('The selected team was not found.')
    const previous = board.teams.find((team) => team.id === board.teamId)
    if (previous) previous.status = TEAM_STATUS_LABELS.free
    if (next) next.status = TEAM_STATUS_LABELS.occupied
    board.teamId = teamId
    return { assignedTeam: next, teams: board.teams }
  })
}

export async function createTeam(name: string, selected: TeamMember[]): Promise<ApiResult<Team>> {
  return withBoard((board) => {
    const team: Team = {
      id: crypto.randomUUID(),
      name: name.trim(),
      status: TEAM_STATUS_LABELS.free,
      members: Array.from(new Map(selected.map((member) => [member.id, member])).values()),
    }
    board.teams.push(team)
    return team
  })
}

export async function saveTeam(team: Team): Promise<ApiResult<Team>> {
  return withBoard((board) => {
    const index = board.teams.findIndex((item) => item.id === team.id)
    if (index < 0) throw new Error('The selected team was not found.')
    board.teams[index] = team
    return team
  })
}
