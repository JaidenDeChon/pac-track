import type { H3Event } from 'h3'
import type { AdminIdentity } from '#shared/types/admin'

/*
 * Admin sign-in. The browser never talks to Supabase: it posts the email and password to
 * /api/admin/session, and the server keeps the resulting tokens in cookies that page scripts cannot read
 * and that are sent only to /api/admin. Every admin request runs in the database as the signed-in account,
 * so row-level security decides what it can read and change; no service key is involved.
 */

/** Cookies are sent to the admin API only, never with a page or a public API call. */
const COOKIE_PATH = '/api/admin'
/** An admin who does nothing for this long signs in again. */
const IDLE_SECONDS = 12 * 60 * 60
/** The access token's cookie goes this long before the token does, so a request never carries one about to lapse. */
const EXPIRY_MARGIN_SECONDS = 30
export const MAX_EMAIL_LENGTH = 254
export const MAX_PASSWORD_LENGTH = 1000

const SAFE_METHODS = new Set(['GET', 'HEAD'])

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

// "__Secure-" makes browsers refuse the cookie unless it was set with Secure over HTTPS.
const cookieName = (kind: 'access' | 'refresh') => `${import.meta.dev ? '' : '__Secure-'}pt-admin-${kind}`
const cookieOptions = () => ({ httpOnly: true, secure: !import.meta.dev, sameSite: 'strict' as const, path: COOKIE_PATH })

function supabaseConfig(event: H3Event) {
  const config = useRuntimeConfig(event)
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw createError({ statusCode: 503, statusMessage: 'Database not configured' })
  }
  return { url: config.supabaseUrl.replace(/\/$/, ''), key: config.supabaseAnonKey }
}

async function requestTokens(event: H3Event, grant: 'password' | 'refresh_token', body: Record<string, string>): Promise<TokenResponse> {
  const { url, key } = supabaseConfig(event)
  return await $fetch<TokenResponse>(`${url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', body, headers: apiKeyHeaders(key) })
}

function saveTokens(event: H3Event, tokens: TokenResponse) {
  setCookie(event, cookieName('access'), tokens.access_token, { ...cookieOptions(), maxAge: Math.max(tokens.expires_in - EXPIRY_MARGIN_SECONDS, 1) })
  setCookie(event, cookieName('refresh'), tokens.refresh_token, { ...cookieOptions(), maxAge: IDLE_SECONDS })
}

function clearTokens(event: H3Event) {
  for (const kind of ['access', 'refresh'] as const) deleteCookie(event, cookieName(kind), cookieOptions())
}

const statusOf = (error: unknown) => (error as { statusCode?: number, status?: number })?.statusCode ?? (error as { status?: number })?.status

/** Calls a Postgres function as the signed-in account. */
async function rpcAs<T>(event: H3Event, token: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { url, key } = supabaseConfig(event)
  return await $fetch<T>(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    body: args,
    headers: { ...apiKeyHeaders(key), Authorization: `Bearer ${token}` }
  })
}

/** Signs in with an email and password. Throws 401 for a wrong pair and 403 for an account that is not an admin. */
export async function signInAdmin(event: H3Event, email: string, password: string): Promise<AdminIdentity> {
  let tokens: TokenResponse
  try {
    tokens = await requestTokens(event, 'password', { email, password })
  } catch (error) {
    const status = statusOf(error)
    if (status === 429) throw createError({ statusCode: 429, statusMessage: 'Too many tries' })
    if (status && status >= 400 && status < 500) throw createError({ statusCode: 401, statusMessage: 'Email or password not recognized' })
    throw createError({ statusCode: 502, statusMessage: 'Sign-in unavailable' })
  }
  const admin = await rpcAs<AdminIdentity | null>(event, tokens.access_token, 'admin_session')
  if (!admin) {
    await revoke(event, tokens.access_token)
    clearTokens(event)
    throw createError({ statusCode: 403, statusMessage: 'Not an admin' })
  }
  saveTokens(event, tokens)
  return admin
}

/** Ends the session at Supabase, so its refresh token stops working too. */
async function revoke(event: H3Event, token: string) {
  const { url, key } = supabaseConfig(event)
  await $fetch(`${url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { ...apiKeyHeaders(key), Authorization: `Bearer ${token}` } })
    .catch(() => undefined)
}

export async function signOutAdmin(event: H3Event) {
  const token = await accessToken(event).catch(() => null)
  if (token) await revoke(event, token)
  clearTokens(event)
}

/** The access token from the cookie, or a new one from the refresh token; null when signed out. */
async function accessToken(event: H3Event): Promise<string | null> {
  const current = getCookie(event, cookieName('access'))
  if (current) return current
  const refresh = getCookie(event, cookieName('refresh'))
  if (!refresh) return null
  try {
    const tokens = await requestTokens(event, 'refresh_token', { refresh_token: refresh })
    saveTokens(event, tokens)
    return tokens.access_token
  } catch (error) {
    const status = statusOf(error)
    if (status && status >= 400 && status < 500 && status !== 429) return null
    throw createError({ statusCode: 502, statusMessage: 'Sign-in unavailable' })
  }
}

/**
 * Lets the request through only for a signed-in admin, checked in the database on every request, so an
 * account taken off the list loses access at once. server/middleware/admin.ts runs this for the whole
 * admin API; adminRpc refuses to work without it.
 */
export async function requireAdmin(event: H3Event): Promise<AdminIdentity> {
  const token = await accessToken(event)
  if (!token) {
    clearTokens(event)
    throw createError({ statusCode: 401, statusMessage: 'Signed out' })
  }
  let admin: AdminIdentity | null
  try {
    admin = await rpcAs<AdminIdentity | null>(event, token, 'admin_session')
  } catch (error) {
    if (statusOf(error) !== 401) throw createError({ statusCode: 502, statusMessage: 'Database unavailable' })
    clearTokens(event)
    throw createError({ statusCode: 401, statusMessage: 'Signed out' })
  }
  if (!admin) {
    clearTokens(event)
    throw createError({ statusCode: 403, statusMessage: 'Not an admin' })
  }
  event.context.admin = { identity: admin, token }
  return admin
}

/** Calls one of the admin_* functions as the admin that requireAdmin let through. */
export async function adminRpc<T>(event: H3Event, name: `admin_${string}`, args: Record<string, unknown> = {}): Promise<T> {
  const token = event.context.admin?.token
  if (!token) throw createError({ statusCode: 401, statusMessage: 'Signed out' })
  try {
    return await rpcAs<T>(event, token, name, args)
  } catch (error) {
    const status = statusOf(error)
    if (status === 401 || status === 403) throw createError({ statusCode: status, statusMessage: 'Not allowed' })
    if (status === 409) throw createError({ statusCode: 409, statusMessage: 'Already decided' })
    if (status === 400) throw createError({ statusCode: 422, statusMessage: 'Not possible for this item' })
    throw createError({ statusCode: 502, statusMessage: 'Database unavailable' })
  }
}

/** Refuses a change that another site's page sent: SameSite cookies already stop it, this does not depend on them. */
export function requireSameOrigin(event: H3Event) {
  if (SAFE_METHODS.has(event.method)) return
  const site = getHeader(event, 'sec-fetch-site')
  const origin = getHeader(event, 'origin')
  const sameHost = () => {
    try {
      return new URL(origin!).host === getRequestHost(event, { xForwardedHost: true })
    } catch {
      return false
    }
  }
  if (site ? site !== 'same-origin' : !sameHost()) {
    throw createError({ statusCode: 403, statusMessage: 'Cross-site request refused' })
  }
}

declare module 'h3' {
  interface H3EventContext {
    admin?: { identity: AdminIdentity, token: string }
  }
}
