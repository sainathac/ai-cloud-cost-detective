export type Severity = 'high' | 'medium' | 'low'

export type Issue = {
  severity: Severity
  title: string
  description: string
  fix_command: string
  resource_name?: string
  issue_type?: string
}

export type Analysis = {
  summary: string
  issues: Issue[]
  estimated_savings: string
}

export type ReportData = {
  resource_group: string
  count: number
  analysis: Analysis
}

export type HistoryRow = {
  id: number
  resource_group: string
  resources_scanned: number
  issues_found: number
  estimated_savings: string | null
  analysis_result: Analysis
  created_at: string
}

const TOKEN_KEY = 'ccc_token'
const BASE = 'http://localhost:8000'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const logout = () => localStorage.removeItem(TOKEN_KEY)

/** Read the email claim from the stored JWT (display only — no server round-trip). */
export function getUserEmail(): string | null {
  const token = getToken()
  if (!token) return null
  try {
    const payload = JSON.parse(
      atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
    ) as { email?: string }
    return payload.email ?? null
  } catch {
    return null
  }
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (res.status === 401 && !path.startsWith('/api/auth')) {
    logout()
    window.location.href = '/login'
    throw new ApiError(401, 'Session expired')
  }

  const body: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail =
      typeof body === 'object' && body !== null && 'detail' in body
        ? (body as { detail: unknown }).detail
        : res.statusText
    throw new ApiError(
      res.status,
      typeof detail === 'string' ? detail : JSON.stringify(detail),
    )
  }
  return body as T
}
