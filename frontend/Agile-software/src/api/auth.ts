// Authentication helpers isolate demo login, token refresh, and sign-out from UI components.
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

export const DEMO_USER: AuthUser = {
  id: 'demo-teacher',
  name: 'Demo Teacher',
  email: 'demo.teacher@gmail.com',
  globalRole: 'TEACHER',
  status: 'ACTIVE',
}

// Keep the access token in memory, not localStorage.
let currentSession: LoginResponse | null = null

let refreshInFlight: Promise<LoginResponse> | null = null

export function getSession() {
  return currentSession
}

export async function login(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase()
  const result = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: normalizedEmail, password }),
  })

  currentSession = result

  return result
}

export async function loginDemo(): Promise<LoginResponse> {
  if (!import.meta.env.DEV) {
    throw new Error('Demo sign-in is only available in development.')
  }

  const result: LoginResponse = {
    accessToken: 'local-development-demo-token',
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: { ...DEMO_USER },
  }
  currentSession = result
  return result
}

export function refreshSession(): Promise<LoginResponse> {
  // Share one refresh request across concurrent callers so tokens cannot race each other.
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
  if (currentSession?.user.id === 'demo-teacher') {
    currentSession = null
    return
  }

  await apiRequest('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  })

  currentSession = null
}