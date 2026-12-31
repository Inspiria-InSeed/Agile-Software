export function showLeaderBacklog(state: { leader: boolean; loading: boolean; failed: boolean; taskCount: number; hasOpenSprint: boolean }) {
  if (!state.leader || state.hasOpenSprint) return false
  // Keep the layout during a refresh, but never present a failed or first load as "no sprint".
  return state.taskCount > 0 || (!state.loading && !state.failed)
}

export function backlogRows<T extends { sprintId: string | null; assigneeId: string | null }>(tasks: T[], people: { id: string; name: string }[]) {
  const names = new Map(people.map((person) => [person.id, person.name]))
  // Colours follow the order people first appear, so the first five are all different.
  const tones = new Map<string, number>()
  return tasks.filter((task) => task.sprintId === null).map((task) => {
    if (task.assigneeId && !tones.has(task.assigneeId)) tones.set(task.assigneeId, tones.size % 5)
    return {
    task,
    tone: task.assigneeId ? tones.get(task.assigneeId) : undefined,
    assignee: task.assigneeId ? names.get(task.assigneeId) ?? 'Unknown member' : null,
  }
  })
}

// Completed tasks remain visible. No leader action can reopen or move them.
export function leaderTaskActions(canManage: boolean, actor: string | undefined,
  assigneeId: string | null | undefined, locked: boolean) {
  const editable = canManage && !!actor && !locked
  return {
    editable,
    canMove: editable,
    canUpdateStatus: editable && actor === assigneeId,
  }
}
