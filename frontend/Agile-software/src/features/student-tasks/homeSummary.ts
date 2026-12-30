// Pure calculations for the student home page, kept apart from React so CI can test them.
import type { Overview, Project, Task } from '../../api/workspace'

export interface ProjectData { project: Project; tasks: Task[]; overview: Overview | null }

const percent = (done: number, total: number) => total ? Math.round(done / total * 100) : 0

export function summarise(data: ProjectData[], userId: string) {
  const projects = data.map(({ project, tasks }) => {
    const done = tasks.filter((t) => t.status === 'DONE').length
    const started = tasks.some((t) => t.status !== 'TODO')
    const status = project.archivedAt ? 'Archived'
      : tasks.length && done === tasks.length ? 'Completed'
      : started ? 'In progress' : 'Not started'
    return { project, status, percent: percent(done, tasks.length) }
  })
  const open = data.filter((d) => !d.project.archivedAt).flatMap((d) => d.tasks)
  const due = (t: Task) => t.dueDate ?? '9999'
  return {
    projects,
    mine: open.filter((t) => t.assigneeId === userId && t.status !== 'DONE')
      .sort((a, b) => due(a).localeCompare(due(b))),
    available: open.filter((t) => !t.assigneeId && t.status === 'TODO'),
    sprints: data.flatMap(({ project, overview }) => {
      const sprint = overview?.currentSprint
      if (project.archivedAt || !sprint || sprint.status !== 'ACTIVE') return []
      const { done, total } = sprint.progress
      return [{ ...sprint, projectTitle: project.title, done, total, percent: percent(done, total) }]
    }),
  }
}
