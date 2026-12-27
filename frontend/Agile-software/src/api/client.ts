// Central fetch wrapper adds API defaults and surfaces server errors to feature-level callers.
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message = data?.message

    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : message || `Request failed (${response.status})`,
    )
  }

  return data as T
}