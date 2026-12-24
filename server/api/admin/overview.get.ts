import type { AdminOverview } from '#shared/types/admin'

/** What waits in each queue. */
export default defineEventHandler(event => adminRpc<AdminOverview>(event, 'admin_overview'))
