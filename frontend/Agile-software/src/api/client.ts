export interface AuthUser {
  id: string
  name: string
  email: string
  globalRole: 'TEACHER' | 'STUDENT'
  status: string
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: AuthUser
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// Tokens live only in memory. The backend owns the HttpOnly refresh cookie.
let session: LoginResponse | null = null
let refreshInFlight: Promise<LoginResponse> | null = null
let generation = 0
const listeners = new Set<() => void>()

export function getSession() { return session }
export function subscribeSession(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function setSession(value: LoginResponse | null) {
  session = value
  listeners.forEach((listener) => listener())
}

async function request(endpoint: string, options: RequestInit = {}, token?: string) {
  const headers = new Headers(options.headers)
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)
  // Do not set Content-Type for FormData: the browser supplies its boundary.
  const response = await fetch(`/api${endpoint}`, { ...options, credentials: 'include', headers })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const message = data?.message
    throw new ApiError(response.status, Array.isArray(message) ? message.join(', ') : message || `Request failed (${response.status})`)
  }
  return response
}

async function json<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  return json<T>(await request(endpoint, options))
}

async function establishSession(endpoint: string, payload: object) {
  // Wait out any prior refresh so its response cookie cannot overwrite login.
  if (refreshInFlight) await refreshInFlight.catch(() => undefined)
  const result = await apiRequest<LoginResponse>(endpoint, { method: 'POST', body: JSON.stringify(payload) })
  generation++
  setSession(result)
  return result
}

export function login(email: string, password: string) {
  return establishSession('/auth/login', { email, password })
}
export function loginWithGoogle(idToken: string) {
  return establishSession('/auth/login/google', { idToken })
}

export function refreshSession(): Promise<LoginResponse> {
  if (!refreshInFlight) {
    const currentGeneration = generation
    refreshInFlight = apiRequest<LoginResponse>('/auth/refresh', { method: 'POST', body: '{}' })
      .then((result) => {
        if (currentGeneration !== generation) throw new ApiError(401, 'Session changed')
        if (session && session.user.id !== result.user.id) throw new ApiError(401, 'Account changed. Sign in again.')
        setSession(result)
        return result
      })
      .catch((error: unknown) => {
        if (currentGeneration === generation) setSession(null)
        throw error
      })
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

export async function logout() {
  // Refresh rotates the cookie; finish that operation before revoking it.
  if (refreshInFlight) await refreshInFlight.catch(() => undefined)
  generation++
  try {
    await apiRequest('/auth/logout', { method: 'POST', body: '{}' })
  } finally {
    setSession(null)
  }
}

export async function authenticatedResponse(endpoint: string, options: RequestInit = {}) {
  const initial = session
  if (!initial) throw new ApiError(401, 'Sign in to continue.')
  const requestGeneration = generation
  try {
    const response = await request(endpoint, options, initial.accessToken)
    if (generation !== requestGeneration || session?.user.id !== initial.user.id) throw new ApiError(401, 'Session changed')
    return response
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || options.signal?.aborted || requestGeneration !== generation || session?.user.id !== initial.user.id) throw error
    // A concurrent request may have already refreshed the same access token.
    const next = session && session.accessToken !== initial.accessToken ? session : await refreshSession()
    if (requestGeneration !== generation || next.user.id !== initial.user.id) throw new ApiError(401, 'Session changed')
    try {
      const response = await request(endpoint, options, next.accessToken)
      if (generation !== requestGeneration || session?.user.id !== initial.user.id) throw new ApiError(401, 'Session changed')
      return response
    } catch (retryError) {
      if (retryError instanceof ApiError && retryError.status === 401 && generation === requestGeneration) setSession(null)
      throw retryError
    }
  }
}

export async function authorizedRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  return json<T>(await authenticatedResponse(endpoint, options))
}

export async function authorizedDownload(endpoint: string) {
  return (await authenticatedResponse(endpoint)).blob()
}
