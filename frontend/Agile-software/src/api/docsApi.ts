// The signed-in backend owns Supabase credentials, access checks and object keys.
import { getSession } from './auth'
import { authenticatedResponse } from './client'

export interface DocumentProject {
  id: string
  title: string
  key: string
  archivedAt: string | null
}

export interface ProjectDocument {
  id: string
  projectId: string
  filename: string
  mediaType: string
  sizeBytes: number
  createdAt: string
  uploader: { id: string; name: string } | null
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function documentUser() {
  return getSession()?.user.id ?? null
}

export function documentError(error: unknown) {
  return error instanceof Error ? error.message : 'Could not access project files.'
}

function request(path: string, options: RequestInit = {}) {
  return authenticatedResponse('/projects' + path, { ...options, cache: 'no-store' })
}

async function listAll<T extends { id: string }>(path: string, signal?: AbortSignal): Promise<T[]> {
  const records = new Map<string, T>()
  for (let page = 1; ; page++) {
    const response = await request(`${path}?page=${page}&limit=100`, { signal })
    const batch: { items: T[]; total: number } = await response.json()
    if (!Array.isArray(batch.items) || !Number.isInteger(batch.total)) throw new Error('Invalid project list response.')
    const previous = records.size
    for (const item of batch.items) {
      if (!uuid.test(item.id)) throw new Error('Invalid record ID.')
      records.set(item.id, item)
    }
    if (records.size >= batch.total) return [...records.values()]
    if (previous === records.size) throw new Error('The list changed while loading. Please retry.')
  }
}

function path(id: string) {
  if (!uuid.test(id)) throw new Error('Select a project first.')
  return '/' + id + '/documents'
}

function checked(items: ProjectDocument[], projectId: string) {
  if (!Array.isArray(items) || items.some((item) => item.projectId !== projectId || !uuid.test(item.id) ||
    !item.filename || !Number.isSafeInteger(item.sizeBytes) || item.sizeBytes <= 0 || !Number.isFinite(Date.parse(item.createdAt)))) {
    throw new Error('Invalid project document response. Reload the document list.')
  }
  return items
}

export async function getDocuments(projectId: string, signal?: AbortSignal) {
  return checked(await listAll<ProjectDocument>(path(projectId), signal), projectId)
}

export function validateFiles(files: File[]) {
  if (!files.length || files.length > 5) return 'Choose between one and five files.'
  for (const file of files) {
    if (!/\.(pdf|docx|xlsx|pptx|txt)$/i.test(file.name)) return 'Choose PDF, DOCX, XLSX, PPTX or TXT files.'
    if (!file.size || file.size > 10 * 1024 * 1024) return 'Each file must be non-empty and no larger than 10 MB.'
  }
  return ''
}

export async function addDocumentation(project: DocumentProject, files: File[]) {
  if (project.archivedAt) throw new Error('Archived projects cannot receive documents.')
  const error = validateFiles(files)
  if (error) throw new Error(error)
  const body = new FormData()
  for (const file of files) body.append('files', file)
  const response = await request(path(project.id), { method: 'POST', body })
  const { items } = await response.json()
  const saved = checked(items, project.id)
  if (saved.length !== files.length) throw new Error('Upload confirmation incomplete. Refresh before retrying.')
  return saved
}

export async function downloadDocument(projectId: string, item: ProjectDocument, signal?: AbortSignal) {
  if (!uuid.test(item.id) || item.projectId !== projectId) throw new Error('This document belongs to another project.')
  const response = await request(path(projectId) + '/' + item.id + '/download', { signal })
  const blob = await response.blob()
  if (blob.type.split(';')[0] !== 'application/octet-stream' || blob.size !== item.sizeBytes) {
    throw new Error('The file download was incomplete or invalid. Please retry.')
  }
  return blob
}
