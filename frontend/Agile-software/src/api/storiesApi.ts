// Story fixtures and storage-backed operations are isolated here for future backend replacement.
import type { ApiResult, UserStory } from '../types'

export const storyStorageKey = 'agile-software-user-stories'
const storyFixture: UserStory[] = [
  { id: 'story-1', key: 'AS-01', projectId: 'agile-software', title: 'Join a project team', description: 'As a student, I can join my project team.' },
  { id: 'story-2', key: 'AS-02', projectId: 'agile-software', title: 'Assign a team to a project', description: 'As a teacher, I can assign a team to a project.' },
  { id: 'story-3', key: 'AS-03', projectId: 'agile-software', title: 'View project documentation', description: 'As a team member, I can view project documentation.' },
]

export function readStories(): UserStory[] {
  const stored = localStorage.getItem(storyStorageKey)
  return stored ? JSON.parse(stored) as UserStory[] : storyFixture.map((story) => ({ ...story }))
}

export async function getStories(projectId: string): Promise<ApiResult<UserStory[]>> {
  try {
    return { data: readStories().filter((story) => story.projectId === projectId), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load user stories.' }
  }
}
