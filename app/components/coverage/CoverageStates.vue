<script setup lang="ts">
/*
 * Coverage by state: a row per state or territory, a column per kind of record. A federal column's
 * data date is the same for every state, so it sits in the header; state records carry their own.
 * Filter and sort are at the top right of the content and in the URL (show, sort).
 */
import type { SourceRun, StateCoverage } from '#shared/types/coverage'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { sourceFreshness, stateSource, STATUS_INFO, type StateRecords } from '~/utils/coverage'
import { arrangeStates, COVERAGE_FILTERS, COVERAGE_SORTS, FEDERAL_COLUMNS, parseCoverageQuery, STATE_COLUMNS } from '~/utils/coverageStates'
import { formatDate } from '~/utils/format'
import { stateName } from '~/utils/states'

const props = defineProps<{ states: StateCoverage[], runs: SourceRun[] }>()

/** Rows shown before "Show all". */
const PREVIEW_ROWS = 12

const route = useRoute()
const router = useRouter()
const view = computed(() => parseCoverageQuery(route.query))
function update(patch: Partial<typeof view.value>) {
  const next = { ...view.value, ...patch }
  router.replace({
    query: {
      ...route.query,
      show: next.show === COVERAGE_FILTERS[0].value ? undefined : next.show,
      sort: next.sort === COVERAGE_SORTS[0].value ? undefined : next.sort
    }
  })
}

const expanded = ref(false)
const arranged = computed(() => arrangeStates(props.states, view.value))
const rows = computed(() => expanded.value ? arranged.value : arranged.value.slice(0, PREVIEW_ROWS))

const columns = computed(() => FEDERAL_COLUMNS.map(c => ({ ...c, freshness: sourceFreshness(c.jobs, props.runs) })))

function stateRecords(state: string, kind: StateRecords) {
  const source = stateSource(state, kind)
  return source ? { source, freshness: sourceFreshness(source.jobs, props.runs) } : null
}
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <section aria-labelledby="h-states">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2
          id="h-states"
          class="sec-title"
        >
          By state
        </h2>
        <p
          class="mt-1 text-sm text-muted"
          aria-live="polite"
        >
          {{ CURRENT_CYCLE }} · {{ arranged.length }} {{ arranged.length === 1 ? 'state or territory' : 'states and territories' }}
        </p>
      </div>
      <div
        class="flex w-full gap-1.5 sm:w-auto"
        role="group"
        aria-label="Filter and sort"
      >
        <USelect
          :model-value="view.show"
          :items="[...COVERAGE_FILTERS]"
          aria-label="Show"
          icon="i-lucide-filter"
          class="min-w-0 flex-1 sm:w-60 sm:flex-none"
          @update:model-value="v => update({ show: v })"
        />
        <USelect
          :model-value="view.sort"
          :items="[...COVERAGE_SORTS]"
          aria-label="Sort by"
          icon="i-lucide-arrow-down-up"
          class="min-w-0 flex-1 sm:w-56 sm:flex-none"
          @update:model-value="v => update({ sort: v })"
        />
      </div>
    </div>

    <!-- Narrow screens have no column headers, so what each count is and its data date go here. -->
    <details class="legend mt-3 rounded-md border border-default bg-default px-3.5 py-2.5 text-sm">
      <summary class="cursor-pointer font-semibold">
        About these counts
      </summary>
      <dl class="mt-2 grid gap-2.5">
        <div
          v-for="c in columns"
          :key="c.key"
        >
          <dt>
            <span class="font-semibold">{{ c.label }}</span>
            <span class="text-muted"> · {{ c.freshness.asOf ? `As of ${formatDate(c.freshness.asOf)}` : STATUS_INFO.missing.label }}<template v-if="c.freshness.status === 'late'"> ({{ STATUS_INFO.late.label }})</template></span>
          </dt>
          <dd class="text-toned">
            {{ c.note }}
          </dd>
        </div>
      </dl>
    </details>

    <table class="grid-table mt-3 w-full overflow-hidden rounded-md border border-default bg-default text-sm tabular-nums">
      <thead>
        <tr>
          <th scope="col">
            State
          </th>
          <th
            v-for="c in columns"
            :key="c.key"
            scope="col"
          >
            <span class="flex items-start gap-0.5">
              {{ c.label }}
              <StampInfo
                :label="`About ${c.label}`"
                :title="c.label"
                :note="c.note"
              />
            </span>
            <span class="stamp">
              <UIcon
                v-if="c.freshness.status === 'late'"
                :name="STATUS_INFO.late.icon"
                class="size-3.5 shrink-0 text-warning"
                aria-hidden="true"
              />
              {{ c.freshness.asOf ? formatDate(c.freshness.asOf) : STATUS_INFO.missing.label }}
              <span
                v-if="c.freshness.status === 'late'"
                class="sr-only"
              >({{ STATUS_INFO.late.label }})</span>
            </span>
          </th>
          <th
            v-for="c in STATE_COLUMNS"
            :key="c.key"
            scope="col"
          >
            <span class="flex items-start gap-0.5">
              {{ c.label }}
              <StampInfo
                :label="`About ${c.label}`"
                :title="c.label"
                :note="c.note"
              />
            </span>
            <span class="stamp">Per state</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="s in rows"
          :key="s.state"
        >
          <th scope="row">
            <NuxtLink
              :to="{ path: '/races', query: { state: s.state } }"
              class="font-semibold text-default no-underline hover:underline"
            >{{ stateName(s.state) }}</NuxtLink>
            <span class="block text-xs font-normal text-muted">{{ s.races || 'No' }} {{ s.races === 1 ? 'race' : 'races' }}</span>
          </th>
          <td
            v-for="c in columns"
            :key="c.key"
            :data-l="c.label"
          >
            <CoverageCell :count="c.cell(s)" />
          </td>
          <td
            v-for="c in STATE_COLUMNS"
            :key="c.key"
            :data-l="c.label"
            :class="{ 'no-source': !stateRecords(s.state, c.key) }"
          >
            <template v-if="stateRecords(s.state, c.key)">
              {{ stateRecords(s.state, c.key)!.freshness.asOf ? formatDate(stateRecords(s.state, c.key)!.freshness.asOf!) : STATUS_INFO.missing.label }}
            </template>
            <span
              v-else
              class="whitespace-nowrap text-muted"
            >None yet</span>
          </td>
        </tr>
        <tr
          v-if="!rows.length"
          class="empty"
        >
          <td
            :colspan="1 + columns.length + STATE_COLUMNS.length"
            class="py-7 text-center text-muted"
          >
            No matches
          </td>
        </tr>
      </tbody>
    </table>

    <div
      v-if="arranged.length > PREVIEW_ROWS"
      class="mt-4 flex justify-center"
    >
      <UButton
        :label="expanded ? `Show ${PREVIEW_ROWS}` : `Show all ${arranged.length}`"
        :aria-expanded="expanded"
        color="neutral"
        variant="outline"
        @click="expanded = !expanded"
      />
    </div>
  </section>
</template>

<style scoped>
.grid-table { border-collapse: separate; border-spacing: 0; }
.grid-table th, .grid-table td { padding: 10px 12px; text-align: left; vertical-align: top; }
.grid-table thead th { font-size: 12px; font-weight: 600; line-height: 1.35; color: var(--pt-ink-2); background: var(--pt-surface-2); }
.grid-table tbody th, .grid-table tbody td { border-top: 1px solid var(--pt-rule); }
.legend { display: none; }
.stamp { display: flex; align-items: center; gap: 4px; margin-top: 2px; font-weight: 400; white-space: nowrap; }

/* Narrow: each state is a block, with its counts in columns under the name. A kind of record with no source is left out. */
@media (max-width: 1100px) {
  .legend { display: block; }
  .grid-table, .grid-table tbody { display: block; }
  .grid-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .grid-table tbody tr { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 10px 14px; padding: 12px 14px; border-top: 1px solid var(--pt-rule); }
  .grid-table tbody tr:first-child { border-top: 0; }
  .grid-table tbody th, .grid-table tbody td { padding: 0; border: 0; }
  .grid-table tbody .no-source { display: none; }
  .grid-table tbody th { grid-column: 1 / -1; font-size: 15px; }
  .grid-table tbody td[data-l]::before { content: attr(data-l); display: block; font-size: 11px; color: var(--pt-ink-3); }
}
</style>
