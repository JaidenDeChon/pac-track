/** Who is signed in; 401 when no one is, 403 for an account that is not an admin. */
export default defineEventHandler(event => requireAdmin(event))
