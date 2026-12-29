// Mock documentation reads and uploads return the same typed result shape as the future backend.
import { getWorkspaceContext } from './workspaceApi'
import type { ApiResult, Documentation } from '../types'

import { readBoard, withBoard } from './projectHistory'

export async function getDocuments(): Promise<ApiResult<Documentation[]>> {
  try {
    return { data: readBoard().documents.map((document) => ({ ...document, files: [...document.files] })), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load documentation.' }
  }
}

export async function addDocumentation(title: string, files: string[], projectId: string): Promise<ApiResult<Documentation>> {
  try {
    const workspaceResult = await getWorkspaceContext(projectId)
    if (workspaceResult.error || !workspaceResult.data) {
      return { data: null, error: workspaceResult.error ?? 'Unable to load project metadata.' }
    }
    const document: Documentation = {
      id: crypto.randomUUID(),
      title: title.trim(),
      project: workspaceResult.data.project.title,
      addedBy: workspaceResult.data.currentUser.name,
      uploadedAt: new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date()),
      files: [...files],
    }
    return withBoard((board) => {
      board.documents.unshift(document)
      return document
    })
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to add documentation.' }
  }
}
