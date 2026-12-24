import type { AdminIdentity, AdminList, AdminOverview } from '#shared/types/admin'

type SessionState = 'checking' | 'out' | 'in' | 'error'
const SIGNED_OUT = 401
const NOT_ADMIN = 403
const TOO_MANY = 429
const ALREADY_DECIDED = 409

const statusOf = (error: unknown) => (error as { statusCode?: number })?.statusCode

/** The admin session as the page knows it. The server checks it again on every request. */
export function useAdmin() {
  const admin = useState<AdminIdentity | null>('pt-admin', () => null)
  const state = useState<SessionState>('pt-admin-state', () => 'checking')
  const overview = useState<AdminOverview | null>('pt-admin-overview', () => null)

  function leave() {
    admin.value = null
    overview.value = null
    state.value = 'out'
  }

  async function check() {
    try {
      admin.value = await $fetch<AdminIdentity>('/api/admin/session')
      state.value = 'in'
    } catch (error) {
      if (statusOf(error) === SIGNED_OUT || statusOf(error) === NOT_ADMIN) leave()
      else state.value = 'error'
    }
  }

  /** Signs in; returns what to tell the person when it did not work, or null. */
  async function signIn(email: string, password: string): Promise<string | null> {
    try {
      admin.value = await $fetch<AdminIdentity>('/api/admin/session', { method: 'POST', body: { email, password } })
      state.value = 'in'
      return null
    } catch (error) {
      switch (statusOf(error)) {
        case SIGNED_OUT: return 'Email or password not recognized.'
        case NOT_ADMIN: return 'This account is not on the list of admins.'
        case TOO_MANY: return 'Too many tries. Wait a few minutes and try again.'
        default: return 'Sign-in is not available right now.'
      }
    }
  }

  async function signOut() {
    await $fetch('/api/admin/session', { method: 'DELETE' }).catch(() => undefined)
    leave()
  }

  /** Runs an admin request; a session that ended brings the sign-in form back. */
  async function request<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (error) {
      if (statusOf(error) === SIGNED_OUT || statusOf(error) === NOT_ADMIN) leave()
      throw error
    }
  }

  async function loadOverview() {
    overview.value = await request(() => $fetch<AdminOverview>('/api/admin/overview'))
  }

  return { admin, state, overview, check, signIn, signOut, request, loadOverview }
}

export interface Decision {
  queue: DecisionQueue
  id: string
  from: string
  to: string
  note?: string
}

/**
 * One review list: loads the rows for the choices in the URL, a page at a time, and makes decisions.
 * `endpoint` is the part after /api/admin/.
 */
export function useAdminList<T>(endpoint: string) {
  const { request, loadOverview } = useAdmin()
  const toast = useToast()
  const route = useRoute()
  const rows = ref([]) as Ref<T[]>
  const total = ref(0)
  const loading = ref(true)
  const failed = ref(false)
  let latest = 0

  const fetchPage = (offset: number) => request(() =>
    $fetch<AdminList<T>>(`/api/admin/${endpoint}`, { query: { ...route.query, offset } }))

  async function load(more = false) {
    const mine = ++latest
    loading.value = true
    failed.value = false
    try {
      const page = await fetchPage(more ? rows.value.length : 0)
      // A newer choice was made while this one loaded.
      if (mine !== latest) return
      rows.value = more ? [...rows.value, ...page.rows] : page.rows
      total.value = page.total
    } catch {
      if (mine === latest) failed.value = true
    } finally {
      if (mine === latest) loading.value = false
    }
  }

  const refresh = () => Promise.all([load(), loadOverview().catch(() => undefined)])

  async function post(decision: Decision): Promise<boolean> {
    try {
      await request(() => $fetch('/api/admin/decisions', { method: 'POST', body: decision }))
      return true
    } catch (error) {
      toast.add(statusOf(error) === ALREADY_DECIDED
        ? { title: 'Someone else decided this first', description: 'The list now shows the current state.', color: 'warning', icon: 'i-lucide-refresh-cw' }
        : { title: 'The decision was not saved', color: 'error', icon: 'i-lucide-circle-alert' })
      return false
    }
  }

  /** Saves a decision, reloads the list and offers to take the decision back. */
  async function decide(decision: Decision, done: string) {
    const saved = await post(decision)
    await refresh()
    if (!saved) return
    const undo = undoMove(decision.queue, decision.from, decision.to)
    toast.add({
      title: done,
      color: 'success',
      icon: 'i-lucide-check',
      actions: undo
        ? [{
            label: 'Undo',
            color: 'neutral',
            variant: 'outline',
            onClick: async () => {
              await post({ queue: decision.queue, id: decision.id, from: decision.to, to: decision.from })
              await refresh()
            }
          }]
        : undefined
    })
  }

  watch(() => route.query, () => load())
  onMounted(() => load())

  return { rows, total, loading, failed, load, decide }
}
