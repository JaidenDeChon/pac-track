<script setup lang="ts">
/** Suggestions and error reports from readers. */
import type { AdminSuggestion } from '#shared/types/admin'

const route = useRoute()
const { rows, total, loading, failed, load, decide } = useAdminList<AdminSuggestion>('suggestions')
const decided = computed(() => route.query.view === 'decided')
const title = (s: AdminSuggestion) => (s.holder_name ? [s.holder_name, s.stance, s.policy].filter(Boolean).join(' ') : undefined)
const kinds = Object.entries(SUGGESTION_KIND_LABELS).map(([value, label]) => ({ value, label }))
</script>

<template>
  <div>
    <AdminListControls
      :views="[{ label: 'Waiting', value: 'waiting' }, { label: 'Decided', value: 'decided' }]"
      :filters="[{ key: 'kind', label: 'All kinds', items: kinds }]"
      :default-sort="decided ? 'new' : 'old'"
      :total="total"
      :loading="loading"
      :noun="['suggestion', 'suggestions']"
    />
    <AdminList
      v-slot="{ row }"
      :rows="rows"
      :total="total"
      :loading="loading"
      :failed="failed"
      :row-key="s => s.id"
      :empty="decided ? 'Nothing decided yet.' : 'Nothing waiting.'"
      @more="load(true)"
      @retry="load()"
    >
      <AdminReviewCard
        :id="row.id"
        queue="suggestions"
        :status="row.status"
        :eyebrow="SUGGESTION_KIND_LABELS[row.kind] ?? plainLabel(row.kind)"
        :title="title(row)"
        :date="`Sent ${formatDay(row.created_at)}`"
        :reviewed="{ by: row.reviewed_by, on: row.reviewed_at && formatDay(row.reviewed_at), note: row.review_note }"
        :decide="decide"
      >
        <p
          v-if="row.message"
          class="text-base wrap-anywhere whitespace-pre-line"
        >
          {{ row.message }}
        </p>
        <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
          <template v-if="row.holder_path">
            <dt class="text-muted">
              Held by
            </dt>
            <dd>
              <AdminOutLink
                :url="row.holder_path"
                :label="row.holder_name ?? row.holder_path"
              />
            </dd>
          </template>
          <template v-if="row.bill_url">
            <dt class="text-muted">
              Bill
            </dt>
            <dd>
              <AdminOutLink
                :url="row.bill_url"
                :label="row.policy ?? row.bill_url"
              />
            </dd>
          </template>
          <template v-if="row.issue || row.issue_other">
            <dt class="text-muted">
              Issue
            </dt>
            <dd class="wrap-anywhere">
              {{ row.issue ?? `${row.issue_other} (not in the list)` }}
            </dd>
          </template>
          <template v-if="row.page_url">
            <dt class="text-muted">
              Page
            </dt>
            <dd><AdminOutLink :url="row.page_url" /></dd>
          </template>
          <template v-if="row.source_url">
            <dt class="text-muted">
              Source
            </dt>
            <dd><AdminOutLink :url="row.source_url" /></dd>
          </template>
          <template v-if="row.contact_email">
            <dt class="text-muted">
              Reply to
            </dt>
            <dd class="wrap-anywhere">
              {{ row.contact_email }}
            </dd>
          </template>
        </dl>
      </AdminReviewCard>
    </AdminList>
  </div>
</template>
