// Pure calculations for the student home page, kept apart from React so CI can test them.
import type { StudentOverviewData, Project, Task } from '../../api/workspace'

export interface ProjectData { project: Project; tasks: Task[]; overview: StudentOverviewData | null }

const percent = (done: number, total: number) => total ? Math.round(done / total * 100) : 0

function projectStatus({ project, overview }: ProjectData) {
  if (project.archivedAt || overview?.project.archivedAt) return 'Archived'
  if (!overview) return 'Active'
  const status = overview.project.status
  if (status === 'DONE' || (!status && overview.percentComplete === 100)) return 'Completed'
  if (status === 'NOT_STARTED') return 'Not started'
  if (status === 'IN_PROGRESS' || overview.currentSprint?.status === 'ACTIVE') return 'In progress'
  // The restricted student summary omits the project status. A rounded
  // percentage alone cannot distinguish an empty project from one just begun.
  return overview.percentComplete > 0 && overview.percentComplete < 100 ? 'In progress' : 'Active'
}

export function summarise(data: ProjectData[], userId: string) {
  // The task list excludes teammates' private assignments.
  const projects = data.map((item) => ({
    project: item.project,
    status: projectStatus(item),
    percent: item.overview ? Math.round(item.overview.percentComplete) : null,
  }))
  const open = data.filter((d) => !d.project.archivedAt && !d.overview?.project.archivedAt).flatMap((d) => d.tasks)
  const due = (t: Task) => t.dueDate ?? '9999'
  return {
    projects,
    mine: open.filter((t) => t.assigneeId === userId && t.status !== 'DONE')
      .sort((a, b) => due(a).localeCompare(due(b))),
    available: open.filter((t) => !t.assigneeId && t.status === 'TODO'),
    sprints: data.flatMap(({ project, overview }) => {
      const sprint = overview?.currentSprint
      if (project.archivedAt || overview?.project.archivedAt || !sprint || sprint.status !== 'ACTIVE') return []
      const { done, total } = sprint.progress
      return [{ ...sprint, projectTitle: project.title, done, total, percent: percent(done, total) }]
    }),
  }
}
