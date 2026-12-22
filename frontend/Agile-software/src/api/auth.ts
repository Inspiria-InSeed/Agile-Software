import { apiRequest } from './client'

export interface AuthUser {
  id: string
  name: string
  email: string
  globalRole: 'STUDENT' | 'TEACHER'
  status: string
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: AuthUser
}

// Keep the access token in memory, not localStorage.
let currentSession: LoginResponse | null = null

let refreshInFlight: Promise<LoginResponse> | null = null

export function getSession() {
  return currentSession
}

export async function login(email: string, password: string) {
  const result = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

  currentSession = result

  return result
}

export function refreshSession(): Promise<LoginResponse> {
  if (!refreshInFlight) {
    refreshInFlight = apiRequest<LoginResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({}),
    })
      .then((result) => {
        currentSession = result
        return result
      })
      .catch((error) => {
        currentSession = null
        throw error
      })
      .finally(() => {
        refreshInFlight = null
      })
  }

  return refreshInFlight
}

export async function logout() {
  await apiRequest('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  })

  currentSession = null
}