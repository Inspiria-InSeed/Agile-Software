// Mock documentation reads and uploads return the same typed result shape as the future backend.
import { getWorkspaceContext } from './workspaceApi'
import type { ApiResult, Documentation } from '../types'

let documents: Documentation[] = [
  { id: 'doc-1', title: 'Project Requirements.pdf', project: 'Agile Software', addedBy: 'Ananya Roy', uploadedAt: '21 Dec 2026', files: ['Project Requirements.pdf'] },
  { id: 'doc-2', title: 'Sprint Plan.docx', project: 'Agile Software', addedBy: 'Priya Das', uploadedAt: '22 Dec 2026', files: ['Sprint Plan.docx'] },
  { id: 'doc-3', title: 'UI Wireframes.pdf', project: 'Agile Software', addedBy: 'Soham Kundu', uploadedAt: '23 Dec 2026', files: ['UI Wireframes.pdf'] },
]

export async function getDocuments(): Promise<ApiResult<Documentation[]>> {
  try {
    return { data: documents.map((document) => ({ ...document, files: [...document.files] })), error: null }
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
    documents = [document, ...documents]
    return { data: document, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to add documentation.' }
  }
}
