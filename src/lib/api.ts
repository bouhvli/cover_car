export class ApiError extends Error {
  constructor(public code: string) {
    super(code)
  }
}

/** `write` is true when the refused request was saving something. */
let onSignedOut = (_write: boolean) => {}
export const whenSignedOut = (fn: (write: boolean) => void) => void (onSignedOut = fn)

export async function api<T = any>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api' + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('network')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const code = data?.error ?? 'server'
    if (code === 'unauthenticated') onSignedOut(method !== 'GET')
    throw new ApiError(code)
  }
  return data as T
}

export const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'server')
