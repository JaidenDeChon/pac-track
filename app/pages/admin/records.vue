<script setup lang="ts">
/** Records under review: is this filing the same person's? The filing on one side, the person's other records on the other. */
import type { AdminLinkDoubt } from '#shared/types/admin'
import { doubtSourceUrl } from '~/utils/linkDoubts'
import { officeLabel, racePath } from '~/utils/record'

const route = useRoute()
const { rows, total, loading, failed, load, decide } = useAdminList<AdminLinkDoubt>('records')
const decided = computed(() => route.query.view === 'decided')
const reasons = Object.entries(DOUBT_REASON_LABELS).map(([value, label]) => ({ value, label }))

const termYears = (t: AdminLinkDoubt['terms'][number]) => `${t.start.slice(0, 4)} to ${t.end?.slice(0, 4) ?? 'now'}`
const office = (t: Pick<AdminLinkDoubt['terms'][number], 'chamber' | 'state' | 'district'>) => officeLabel({ ...t, jurisdiction: 'us' })
</script>

<template>
  <div>
    <AdminListControls
      :views="[{ label: 'Waiting', value: 'waiting' }, { label: 'Decided', value: 'decided' }]"
      :filters="[{ key: 'kind', label: 'All reasons', items: reasons }]"
      :default-sort="decided ? 'new' : 'old'"
      old-label="Name"
      :total="total"
      :loading="loading"
      :noun="['record', 'records']"
    />
    <AdminList
      v-slot="{ row }"
      :rows="rows"
      :total="total"
      :loading="loading"
      :failed="failed"
      :row-key="d => d.id"
      :empty="decided ? 'Nothing decided yet.' : 'Nothing waiting.'"
      @more="load(true)"
      @retry="load()"
    >
      <AdminReviewCard
        :id="row.id"
        queue="records"
        :status="row.status"
        :eyebrow="DOUBT_REASON_LABELS[row.reason] ?? plainLabel(row.reason)"
        :date="`As of ${formatDay(row.as_of)}`"
        :title="row.person.name"
        :reviewed="{ by: row.reviewed_by, on: row.reviewed_on && formatDay(row.reviewed_on), note: row.review_note }"
        :decide="decide"
      >
        <p>
          {{ row.note }}
        </p>
        <div class="grid gap-3 md:grid-cols-2">
          <section class="rounded-md bg-muted p-3">
            <h3 class="font-semibold">
              Filing in question
            </h3>
            <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="font-mono text-xs">{{ row.value }}</span>
              <AdminOutLink
                v-if="doubtSourceUrl(row)"
                :url="doubtSourceUrl(row)!"
                label="View on fec.gov"
              />
            </p>
          </section>
          <section class="rounded-md bg-muted p-3">
            <h3 class="font-semibold">
              <NuxtLink
                :to="`/officials/${row.person.slug}`"
                class="underline"
              >
                {{ row.person.name }}
              </NuxtLink>
            </h3>
            <ul class="mt-1.5 space-y-1.5">
              <li
                v-for="t in row.terms.slice(0, 3)"
                :key="t.start"
                class="flex items-start gap-2"
              >
                <PartyChip
                  :party="t.party"
                  class="shrink-0"
                />
                <span>{{ office(t) }}, {{ termYears(t) }}</span>
              </li>
              <li
                v-for="c in row.candidacies.slice(0, 3)"
                :key="`${c.year}-${c.state}-${c.office_slug}`"
                class="flex items-start gap-2"
              >
                <PartyChip
                  :party="c.party"
                  class="shrink-0"
                />
                <NuxtLink
                  :to="racePath(c)"
                  class="underline"
                >
                  Candidate, {{ office(c) }}, {{ c.year }}
                </NuxtLink>
              </li>
              <li
                v-if="row.other_ids.length"
                class="flex flex-wrap gap-x-3 gap-y-1"
              >
                <AdminOutLink
                  v-for="other in row.other_ids"
                  :key="other"
                  class="font-mono text-xs"
                  :url="doubtSourceUrl({ scheme: row.scheme, value: other }) ?? ''"
                  :label="other"
                />
              </li>
            </ul>
          </section>
        </div>
        <p
          v-if="row.status !== 'confirmed'"
          class="text-xs text-muted"
        >
          A filing marked as a different person's stays listed on this person's page, with that finding, until its money is separated.
        </p>
      </AdminReviewCard>
    </AdminList>
  </div>
</template>
