<script setup lang="ts">
/** Positions, bill summaries and stated reasons: each with its sources, archived copies and history. */
import type { AdminPosition } from '#shared/types/admin'

const route = useRoute()
const { rows, total, loading, failed, load, decide } = useAdminList<AdminPosition>('positions')
const decided = computed(() => route.query.view === 'decided')
const kinds = Object.entries(POSITION_KIND_LABELS).map(([value, label]) => ({ value, label }))
const issues = ISSUES.map(i => ({ value: i.slug, label: i.name }))

const NEEDS_COPY = { approved: 'Needs an archived copy of each source before it can be approved.' }

function title(p: AdminPosition): string {
  if (p.kind === 'tag') return `${p.holder?.name ?? ''} ${p.stance} ${p.policy ?? p.bill?.title ?? ''}`
  if (p.kind === 'stated_reason') return p.holder?.name ?? ''
  return p.bill?.title ?? ''
}
const billLabel = (b: NonNullable<AdminPosition['bill']>) => `${b.title} (${b.type.toUpperCase()} ${b.number})`
const last = (p: AdminPosition) => p.history.findLast(e => e.actor_kind === 'admin')
</script>

<template>
  <div>
    <AdminListControls
      :views="[{ label: 'Waiting', value: 'waiting' }, { label: 'Decided', value: 'decided' }]"
      :filters="[{ key: 'kind', label: 'All kinds', items: kinds }, { key: 'issue', label: 'All issues', items: issues }]"
      :default-sort="decided ? 'new' : 'old'"
      :total="total"
      :loading="loading"
      :noun="['item', 'items']"
    />
    <AdminList
      v-slot="{ row }"
      :rows="rows"
      :total="total"
      :loading="loading"
      :failed="failed"
      :row-key="p => p.id"
      :empty="decided ? 'Nothing decided yet.' : 'Nothing waiting.'"
      @more="load(true)"
      @retry="load()"
    >
      <AdminReviewCard
        :id="row.id"
        :queue="row.kind"
        :status="row.status"
        :eyebrow="[POSITION_KIND_LABELS[row.kind], row.issue].filter(Boolean).join(' · ')"
        :date="`Proposed ${formatDay(row.created_at)}`"
        :title="title(row)"
        :reviewed="decided && last(row) ? { by: last(row)!.actor_name, on: formatDay(last(row)!.created_at), note: last(row)!.notes } : undefined"
        note-hint="Readers see this in the item's history"
        :blocked="row.can_approve ? undefined : NEEDS_COPY"
        :decide="decide"
      >
        <blockquote
          v-if="row.quote || row.excerpt"
          class="border-s-2 border-secondary ps-3 text-base wrap-anywhere whitespace-pre-line"
        >
          {{ row.quote ?? row.excerpt }}
        </blockquote>
        <template v-if="row.kind === 'bill_summary'">
          <p class="text-base">
            {{ row.does_line }}
          </p>
          <p
            v-if="row.cost_line"
            class="text-base"
          >
            {{ row.cost_line }}
          </p>
        </template>
        <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
          <template v-if="row.bill">
            <dt class="text-muted">
              Bill
            </dt>
            <dd>
              <AdminOutLink
                :url="row.bill.source_url"
                :label="billLabel(row.bill)"
              />
            </dd>
          </template>
          <template v-if="row.holder?.path">
            <dt class="text-muted">
              Page
            </dt>
            <dd>
              <NuxtLink
                :to="row.holder.path"
                class="text-toned underline"
              >
                {{ row.holder.name }}
              </NuxtLink>
            </dd>
          </template>
          <template v-if="row.evidence_date || row.locator">
            <dt class="text-muted">
              Where in the source
            </dt>
            <dd>{{ [row.locator, row.evidence_date && formatDay(row.evidence_date)].filter(Boolean).join(', ') }}</dd>
          </template>
          <template
            v-for="s in row.sources"
            :key="s.url"
          >
            <dt class="text-muted">
              {{ SOURCE_KIND_LABELS[s.kind] ?? plainLabel(s.kind) }}
            </dt>
            <dd>
              <AdminOutLink
                :url="s.url"
                :label="s.title ?? s.url"
              />
              <span class="block text-xs text-muted">{{ s.archived_at ? `Archived ${formatDay(s.archived_at)}` : 'No archived copy' }}</span>
            </dd>
          </template>
          <template v-if="row.verification_status">
            <dt class="text-muted">
              Source check
            </dt>
            <dd>
              {{ plainLabel(row.verification_status) }}<template v-if="row.last_verified_at">
                , {{ formatDay(row.last_verified_at) }}
              </template>
            </dd>
          </template>
        </dl>
        <details v-if="row.history.length">
          <summary class="cursor-pointer text-toned">
            History ({{ row.history.length }})
          </summary>
          <ol class="mt-2 space-y-1.5 border-s border-default ps-3">
            <li
              v-for="(e, i) in row.history"
              :key="i"
            >
              <span class="font-semibold">{{ statusLabel(e.event) }}</span>
              <span class="text-toned"> by {{ e.actor_name ?? plainLabel(e.actor_kind) }}, {{ formatDay(e.created_at) }}</span>
              <span
                v-if="e.notes"
                class="block whitespace-pre-line text-toned"
              >{{ e.notes }}</span>
            </li>
          </ol>
        </details>
      </AdminReviewCard>
    </AdminList>
  </div>
</template>
