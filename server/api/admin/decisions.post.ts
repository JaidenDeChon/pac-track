/**
 * Makes one decision. Body: queue, id, from (the status shown), to, note (optional).
 * 409 when someone else decided first; 422 when the item does not allow the decision.
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event)
  const { queue, id, from, to } = body ?? {}
  const note = typeof body?.note === 'string' ? body.note.trim() : ''
  if (!isDecisionQueue(queue) || typeof id !== 'string' || typeof from !== 'string'
    || !movesFrom(queue, from).some(m => m.to === to) || note.length > MAX_NOTE_LENGTH) {
    throw createError({ statusCode: 422, statusMessage: 'Not possible for this item' })
  }
  return await adminRpc<{ status: string }>(event, 'admin_decide', { p_queue: queue, p_id: id, p_from: from, p_to: to, p_note: note || null })
})
