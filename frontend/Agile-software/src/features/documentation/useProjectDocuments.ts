import { useCallback } from 'react'
import { documentUser, getDocuments, type DocumentProject } from '../../api/docsApi'
import { useResource } from '../../components/common/useResource'

export function useProjectDocuments(project: DocumentProject, tab: string, includeOverview = true) {
  const active = tab === 'Documentation' || (includeOverview && tab === 'Overview')
  const { id } = project
  const load = useCallback(async () => {
    if (!active) return []
    return getDocuments(id)
  }, [id, active])
  const result = useResource(load)
  return {
    signedIn: Boolean(documentUser()), project,
    documents: result.data ?? [],
    loading: result.loading, error: result.error,
    count: active ? result.data?.length : undefined,
    reload: result.reload,
    uploaded: result.reload,
  }
}
export type DocumentLibrary = ReturnType<typeof useProjectDocuments>
