export type Account = { readonly id: string; readonly email: string; readonly timezone: string }
export type Habit = { readonly id: string; readonly title: string; readonly detail: string | null }

export class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { cache: 'no-store', ...options })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new RequestError(response.status, body.error ?? 'Something went wrong. Try again.')
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export function failureMessage(error: unknown) {
  return error instanceof RequestError ? error.message : 'Couldn’t reach Forward. Check your connection and try again.'
}
