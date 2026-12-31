import type { SprintDetail, SprintInfo, SprintTask } from '../../api/workspace'

export function sprintUrl(project: string, sprint?: string, view?: 'history' | 'report', issue?: string) {
  const query = new URLSearchParams({ project, tab: 'sprints' })
  if (sprint) query.set('sprint', sprint)
  if (view) query.set('view', view)
  if (issue) query.set('issue', issue)
  return '/workspace/project?' + query
}

export function sprintList(sprints: SprintInfo[], history: boolean) {
  return sprints.filter((s) => (s.status === 'COMPLETED') === history)
    .sort((a, b) => history
      ? (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
      : a.status.localeCompare(b.status) || (a.plannedStartDate ?? 'z').localeCompare(b.plannedStartDate ?? 'z'))
}

export const taskStates = {
  TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review',
  CHANGES_REQUESTED: 'Changes requested', DONE: 'Done',
} satisfies Record<SprintTask['status'], string>

export function sprintReport(sprint: SprintDetail) {
  const rows = (Object.keys(taskStates) as SprintTask['status'][]).map((status) => {
    const tasks = sprint.tasks.filter((task) => task.status === status)
    return { status, count: tasks.length, points: tasks.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0) }
  })
  // The start commitment can differ from the final scope after tasks move.
  const done = sprint.completedPoints ?? rows.find((r) => r.status === 'DONE')!.points
  const remaining = sprint.remainingPoints ?? rows.filter((r) => r.status !== 'DONE').reduce((n, r) => n + r.points, 0)
  return {
    rows, done, remaining, scope: done + remaining, commitment: sprint.committedPoints,
    unestimated: sprint.tasks.filter((task) => task.storyPoints == null).length,
  }
}
