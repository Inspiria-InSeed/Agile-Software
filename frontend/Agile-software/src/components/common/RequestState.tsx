export default function RequestState({ loading, error, retry }: { loading?: boolean; error?: string; retry?: () => void }) {
  if (loading) return <p className="empty-state" role="status">Loading…</p>
  if (!error) return null
  return <div role="alert" className="inline-error request-error">{error} {retry && <button type="button" className="button button-secondary" onClick={retry}>Retry</button>}</div>
}
