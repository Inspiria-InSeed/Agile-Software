import type { TaskItem } from '../../types'

export function sprintSelection(tasks: TaskItem[], sprintId: string, toggled: Set<string>) {
  const current = tasks.filter((task) => task.sprintId === sprintId)
  const backlog = tasks.filter((task) => task.sprintId === null && task.status !== 'Complete')
  const changed = (task: TaskItem) => task.status !== 'Complete' && toggled.has(task.id)
  const addTaskIds = backlog.filter(changed).map((task) => task.id)
  const removeTaskIds = current.filter(changed).map((task) => task.id)
  return {
    current, backlog, addTaskIds, removeTaskIds,
    total: current.length + addTaskIds.length - removeTaskIds.length,
    overLimit: addTaskIds.length > 50 || removeTaskIds.length > 50,
  }
}
