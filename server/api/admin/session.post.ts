import type { AdminIdentity } from '#shared/types/admin'

/** Signs an admin in. Body: email, password. Sets the session cookies. */
export default defineEventHandler(async (event): Promise<AdminIdentity> => {
  const body = await readBody<{ email?: unknown, password?: unknown }>(event)
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!email || !password || email.length > MAX_EMAIL_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw createError({ statusCode: 401, statusMessage: 'Email or password not recognized' })
  }
  return await signInAdmin(event, email, password)
})
