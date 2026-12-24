<script setup lang="ts">
/** Admin overview: what waits in each queue, and the latest decisions. */
import type { AdminActivity } from '#shared/types/admin'

const RECENT = 6
const { overview } = useAdmin()
const { rows, loading } = useAdminList<AdminActivity>('activity')

const queues = [
  { key: 'suggestions', to: '/admin/suggestions' },
  { key: 'records', to: '/admin/records' },
  { key: 'matches', to: '/admin/matches' },
  { key: 'reports', to: '/admin/matches?view=reported' },
  { key: 'positions', to: '/admin/positions' }
] as const
</script>

<template>
  <div>
    <h2 class="font-heading text-xl">
      Waiting for review
    </h2>
    <ul class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <li
        v-for="queue in queues"
        :key="queue.key"
      >
        <NuxtLink
          :to="queue.to"
          class="flex h-full flex-col rounded-md border border-default bg-default p-4 transition-colors hover:bg-elevated"
        >
          <span class="text-sm font-semibold">{{ QUEUE_LABELS[queue.key] }}</span>
          <span class="mt-2 font-display text-4xl leading-none">{{ overview ? overview[queue.key].waiting.toLocaleString('en-US') : '–' }}</span>
          <span class="mt-2 text-xs text-muted">{{ overview?.[queue.key].oldest ? `Oldest ${formatDay(overview[queue.key].oldest!)}` : overview ? 'Nothing waiting' : 'Loading' }}</span>
        </NuxtLink>
      </li>
    </ul>

    <div class="mt-9 flex items-baseline justify-between gap-3">
      <h2 class="font-heading text-xl">
        Latest decisions
      </h2>
      <NuxtLink
        v-if="rows.length"
        to="/admin/activity"
        class="text-sm text-toned underline"
      >
        See all
      </NuxtLink>
    </div>
    <AdminActivityTable
      v-if="rows.length"
      class="mt-3"
      :rows="rows.slice(0, RECENT)"
    />
    <p
      v-else
      class="mt-3 text-sm text-muted"
    >
      {{ loading ? 'Loading' : 'No decisions yet.' }}
    </p>
  </div>
</template>
