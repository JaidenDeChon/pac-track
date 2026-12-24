/** Signs out here and at Supabase. */
export default defineEventHandler(async (event) => {
  await signOutAdmin(event)
  return sendNoContent(event)
})
