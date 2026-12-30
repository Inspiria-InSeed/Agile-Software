import type { TaskItem } from '../../types'

export function groupTasks(tasks: TaskItem[], userId: string, query: string, isAvailable: (task: TaskItem) => boolean) {
  const needle = query.trim().toLowerCase()
  const found = tasks.filter((task) => (task.key + ' ' + task.title).toLowerCase().includes(needle))
  return [
    { title: 'My tasks', items: found.filter((task) => task.assigneeId === userId) },
    { title: 'Available tasks', items: found.filter(isAvailable) },
  ]
}

// Only name a sprint in the heading when every listed task agrees on it.
export function sharedSprint(tasks: TaskItem[]) {
  const names = new Set(tasks.map((task) => task.sprintName).filter(Boolean))
  return names.size === 1 ? [...names][0] : undefined
}
