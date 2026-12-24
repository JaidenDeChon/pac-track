import type { SuggestionErrors } from '#shared/types/suggestion'
import { MAX_SUGGESTION_BYTES, parseSuggestion, TRAP_FIELD } from '#shared/utils/suggestions'

const fail = (statusCode: number, message: string, data?: { errors: SuggestionErrors }) =>
  createError({ statusCode, message, data })

/**
 * Saves a reader's suggestion or report (public.submit_suggestion). Takes JSON from this site's own
 * form only. Answers 204 when saved, 400 with a message per field when something needs a change, 429
 * when a limit was reached, and 503 when it could not be saved.
 */
export default defineEventHandler(async (event) => {
  const site = getRequestHeader(event, 'sec-fetch-site')
  if (site && site !== 'same-origin') throw fail(403, 'Use the form on this site.')
  if (!getRequestHeader(event, 'content-type')?.startsWith('application/json')) throw fail(415, 'Send JSON.')

  const raw = await readRawBody(event) ?? ''
  if (Buffer.byteLength(raw) > MAX_SUGGESTION_BYTES) throw fail(413, 'This is too long to send.')
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw fail(400, 'Send JSON.')
  }

  if ((body as Record<string, unknown> | null)?.[TRAP_FIELD]) throw fail(400, 'This could not be sent. Reload the page and try again.')
  const { value, errors } = parseSuggestion(body)
  if (errors) throw fail(400, 'Some fields need a change.', { errors })

  let result: { status: 'saved' | 'limited' }
  try {
    result = await rpc(event, 'submit_suggestion', { p_suggestion: value, p_sender: senderAddress(event) })
  } catch (error) {
    // The error can quote what the reader sent, so only its status is logged.
    console.error('submit_suggestion failed', (error as { statusCode?: number, code?: string }).statusCode ?? (error as { code?: string }).code ?? 'unknown')
    throw fail(503, 'This could not be saved. Try again later.')
  }
  if (result.status === 'limited') throw fail(429, 'Too many have been sent recently. Try again later.')

  setResponseStatus(event, 204)
  return null
})
