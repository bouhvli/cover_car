import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { SignJWT, jwtVerify } from 'jose'
import { getDb } from './db.js'

/** An error whose code the client knows how to translate. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

export interface User {
  id: number
  email: string
  name: string
  lang: 'fr' | 'en' | 'es'
}

export interface Ctx {
  user: User
  params: number[]
  query: URLSearchParams
  body: unknown
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value)
  if (!r.success) throw new ApiError(400, 'invalid')
  return r.data
}

const MAX_BODY = 1_000_000

export async function readBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined) return req.body // already parsed by Vercel
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new ApiError(413, 'invalid')
    chunks.push(chunk as Buffer)
  }
  if (!size) return undefined
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ApiError(400, 'invalid')
  }
}

export function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data ?? null))
}

// ---- session cookie ----

const COOKIE = 'scrap_session'
const DAYS = 7

function secret() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set and have at least 32 characters')
  return new TextEncoder().encode(s)
}

function writeCookie(res: ServerResponse, value: string, maxAge: number) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : ''
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`)
}

export async function startSession(res: ServerResponse, userId: number, version: number) {
  const token = await new SignJWT({ v: version })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(secret())
  writeCookie(res, token, DAYS * 86400)
}

export const endSession = (res: ServerResponse) => writeCookie(res, '', 0)

export async function currentUser(req: IncomingMessage): Promise<User> {
  const token = req.headers.cookie
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + '='))
    ?.slice(COOKIE.length + 1)
  if (!token) throw new ApiError(401, 'unauthenticated')
  const key = secret()
  let id: number, version: unknown
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    id = Number(payload.sub)
    version = payload.v
  } catch {
    throw new ApiError(401, 'unauthenticated')
  }
  const [u] = await getDb().query(
    `select id, email, name, lang from users where id = $1 and active and token_version = $2`,
    [id, version],
  )
  if (!u) throw new ApiError(401, 'unauthenticated')
  return u
}
