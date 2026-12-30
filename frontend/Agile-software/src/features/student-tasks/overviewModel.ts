// Pure calculations for the student Overview tab, kept apart from React so CI can test them.
import type { Overview, Task } from '../../api/workspace'

export function overviewModel(tasks: Task[], overview: Overview, userId: string, archived = false) {
  const due = (task: Task) => task.dueDate ?? '9999'
  const sprint = overview.currentSprint
  return {
    mine: tasks.filter((t) => t.assigneeId === userId && t.status !== 'DONE')
      .sort((a, b) => due(a).localeCompare(due(b))),
    available: archived ? 0 : tasks.filter((t) => !t.assigneeId && t.status === 'TODO').length,
    complete: Math.round(overview.percentComplete),
    sprint: sprint && {
      ...sprint,
      percent: sprint.progress.total ? Math.round(sprint.progress.done / sprint.progress.total * 100) : 0,
    },
  }
}
