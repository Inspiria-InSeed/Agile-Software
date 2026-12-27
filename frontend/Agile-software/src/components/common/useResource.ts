import { useCallback, useEffect, useState } from 'react'

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The request failed. Please try again.'
}

// Resource state is scoped to the current loader and invalidated on route changes.
export function useResource<T>(load: () => Promise<T>) {
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const [result, setResult] = useState<{ load: () => Promise<T>; version: number; data?: T; error?: string }>()
  useEffect(() => {
    let active = true
    void load().then(
      (data) => { if (active) setResult({ load, version, data }) },
      (error: unknown) => { if (active) setResult({ load, version, error: errorMessage(error) }) },
    )
    return () => { active = false }
  }, [load, version])
  const current = result?.load === load && result.version === version ? result : undefined
  return { data: current?.data, error: current?.error, loading: !current, reload }
}
