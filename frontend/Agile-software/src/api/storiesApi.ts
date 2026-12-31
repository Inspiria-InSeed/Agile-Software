import { api, type Story } from './workspace'
import { result } from './workspaceApi'

export const storyView = (story: Story) => ({ ...story, description: story.description ?? '' })
export const getStories = (projectId: string) => result(async () => (await api.stories(projectId)).map(storyView))
