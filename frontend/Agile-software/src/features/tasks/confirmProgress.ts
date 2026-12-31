import type { TaskStatus } from '../../types'

export function confirmProgress(next: TaskStatus) {
  return next !== 'Complete' || window.confirm('Mark this task as Done? Its status, priority, assignee and sprint will be locked.')
}
