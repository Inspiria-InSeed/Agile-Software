import { label, type Overview } from './workspace'
import type { LiveProject } from './workspaceApi'
import type { ProjectDocument } from './docsApi'
import type { Sprint, TaskItem, UserStory } from '../types'

export type Category = 'Project' | 'Team' | 'Story' | 'Task' | 'Sprint' | 'Document'
export interface Update {
  id: string; category: Category; title: string; detail: string; actor?: string; at: string
}
const kinds: Record<string, Category> = {
  PROJECT: 'Project', TEAM: 'Team', STORY: 'Story', TASK: 'Task', ISSUE: 'Task',
  SPRINT: 'Sprint', PROJECT_DOCUMENT: 'Document', DOCUMENT: 'Document',
}

// Combine visible records with the supervisor audit window. Never copy private events to browser storage.
export function timeline(live: LiveProject, audit: Overview['recentWorkUpdates'], tasks: TaskItem[],
  stories: UserStory[], sprints: Sprint[], documents: ProjectDocument[]) {
  const entries: Update[] = audit.map((row) => ({
    id: row.id, category: kinds[row.targetType] ?? 'Project', title: label(row.action),
    detail: row.targetTitle ?? live.record.title, actor: row.actorName ?? undefined, at: row.createdAt,
  }))
  function add(category: Category, action: string, id: string, detail: string, at?: string, actor?: string) {
    if (!at || audit.some((event) => event.action === action && event.targetId === id)) return
    entries.push({ id: action + '-' + id, category, title: label(action), detail, actor, at })
  }
  const { record, team } = live
  add('Project', 'PROJECT_CREATED', record.id, record.title, record.createdAt)
  if (team) {
    add('Team', 'TEAM_CREATED', team.id, team.name, team.createdAt)
    for (const member of team.members) add('Team', 'MEMBER_JOINED_TEAM', member.id, member.user.name + ' · ' + team.name, member.joinedAt)
  }
  for (const story of stories) add('Story', 'STORY_CREATED', story.id, story.key + ' · ' + story.title, story.createdAt)
  for (const task of tasks) add('Task', 'TASK_CREATED', task.id, task.key + ' · ' + task.title, task.createdAt)
  for (const sprint of sprints) add('Sprint', 'SPRINT_CREATED', sprint.id, sprint.name, sprint.createdAt)
  for (const file of documents) add('Document', 'DOCUMENT_UPLOADED', file.id, file.filename, file.createdAt, file.uploader?.name)
  return entries.sort((a,b) => Date.parse(a.at) - Date.parse(b.at))
}
export const recent = (entries: Update[]) => entries.slice(-6).reverse()
