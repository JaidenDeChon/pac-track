<script setup lang="ts">
/** Donor matches: pairs the rules proposed, merges a reader reported, active merges, and what was decided. */
import type { AdminDonorMatch } from '#shared/types/admin'
import { titleCaseName } from '~/utils/record'
import { STATE_NAMES } from '~/utils/states'

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()
const { overview } = useAdmin()
const { rows, total, loading, failed, load, decide } = useAdminList<AdminDonorMatch>('matches')

const view = computed(() => matchView(route.query.view))
const views = computed(() => [
  { label: 'Waiting', value: 'proposed' },
  { label: overview.value?.reports.waiting ? `Reported (${overview.value.reports.waiting})` : 'Reported', value: 'reported' },
  { label: 'Merged', value: 'merged' },
  { label: 'Decided', value: 'decided' }
])
const states = Object.entries(STATE_NAMES).map(([value, label]) => ({ value, label }))
const EMPTY: Record<MatchView, string> = {
  proposed: 'Nothing waiting.',
  reported: 'No open reports.',
  merged: 'No merged records.',
  decided: 'Nothing decided yet.'
}

// The name filter writes to the URL a moment after typing stops.
const search = ref(String(route.query.q ?? ''))
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const { q: _, ...rest } = route.query
    router.replace({ query: v.trim() ? { ...rest, q: v.trim() } : rest })
  }, SEARCH_DELAY_MS)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <AdminListControls
      :views="views"
      :filters="[{ key: 'state', label: 'All states', items: states }]"
      :default-sort="view === 'decided' ? 'new' : 'old'"
      old-label="Highest score"
      :total="total"
      :loading="loading"
      :noun="['pair', 'pairs']"
    >
      <template #filter>
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Filter by name"
          aria-label="Filter pairs by donor name"
          :maxlength="MAX_ADMIN_QUERY_LENGTH"
          class="w-full sm:w-48"
        />
      </template>
    </AdminListControls>
    <AdminList
      v-slot="{ row }"
      :rows="rows"
      :total="total"
      :loading="loading"
      :failed="failed"
      :row-key="m => m.id"
      :empty="EMPTY[view]"
      @more="load(true)"
      @retry="load()"
    >
      <AdminReviewCard
        :id="String(row.id)"
        queue="matches"
        :status="row.status"
        :status-text="row.status === 'rejected' ? 'Kept apart' : undefined"
        :eyebrow="row.method === 'admin' ? 'Merged by an admin' : `Match score ${row.confidence.toFixed(2)}`"
        :date="`Found ${formatDay(row.created_at)}`"
        :reviewed="{ by: row.reviewed_by, on: row.reviewed_at && formatDay(row.reviewed_at), note: row.review_note }"
        :decide="decide"
      >
        <div class="grid gap-3 md:grid-cols-2">
          <AdminDonorRecord :record="row.a" />
          <AdminDonorRecord :record="row.b" />
        </div>
        <ul
          v-if="row.evidence.parts?.length"
          aria-label="What the score is made of"
          class="flex flex-wrap gap-1.5"
        >
          <li
            v-for="p in row.evidence.parts"
            :key="p.rule"
            class="rounded-full border border-default px-2 py-0.5 text-xs text-toned"
          >
            {{ p.detail ? `${plainLabel(p.rule)} (${titleCaseName(p.detail)})` : plainLabel(p.rule) }} <span class="font-semibold text-default">{{ signedWeight(p.weight) }}</span>
          </li>
        </ul>
        <p v-if="row.evidence.held && row.status === 'proposed'">
          Held for review: {{ row.evidence.held }}.
        </p>
        <section
          v-for="r in row.reports"
          :key="r.id"
          class="rounded-md border border-warning bg-warning-tint p-3"
        >
          <h3 class="font-semibold">
            Reported {{ formatDay(r.created_at) }}
          </h3>
          <p class="mt-1 wrap-anywhere whitespace-pre-line">
            {{ r.message }}
          </p>
          <p
            v-if="r.contact_email"
            class="mt-1 wrap-anywhere text-toned"
          >
            Reply to {{ r.contact_email }}
          </p>
          <AdminOutLink
            v-if="r.page_url"
            :url="r.page_url"
          />
          <div class="mt-2 flex flex-wrap gap-2">
            <UButton
              v-for="m in movesFrom('reports', 'new')"
              :key="m.to"
              :label="m.label"
              :icon="m.icon"
              color="neutral"
              variant="outline"
              size="sm"
              @click="decide({ queue: 'reports', id: r.id, from: 'new', to: m.to }, m.done)"
            />
          </div>
        </section>
      </AdminReviewCard>
    </AdminList>
  </div>
</template>
