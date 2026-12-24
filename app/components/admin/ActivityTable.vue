<script setup lang="ts">
/** Decisions, one row each: what was decided, on what, by whom and when. */
import type { AdminActivity } from '#shared/types/admin'

defineProps<{ rows: AdminActivity[] }>()

const itemLabel = (a: AdminActivity) => a.queue === 'suggestions'
  ? SUGGESTION_KIND_LABELS[a.label ?? ''] ?? plainLabel(a.label ?? '')
  : a.label ?? ''
</script>

<template>
  <div class="overflow-x-auto rounded-md border border-default bg-default">
    <table class="w-full text-left text-sm">
      <thead class="border-b border-default text-xs text-muted">
        <tr>
          <th
            scope="col"
            class="px-4 py-2 font-semibold"
          >
            Decision
          </th>
          <th
            scope="col"
            class="px-4 py-2 font-semibold"
          >
            Item
          </th>
          <th
            scope="col"
            class="px-4 py-2 font-semibold"
          >
            Admin
          </th>
          <th
            scope="col"
            class="px-4 py-2 font-semibold"
          >
            Date
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-default">
        <tr
          v-for="a in rows"
          :key="`${a.queue}-${a.id}`"
          class="align-top"
        >
          <td class="px-4 py-2.5 font-semibold whitespace-nowrap">
            {{ decisionLabel(a) }}
          </td>
          <td class="min-w-44 px-4 py-2.5">
            {{ itemLabel(a) }}
            <span class="block text-xs text-muted">{{ QUEUE_LABELS[a.queue] }}</span>
            <span
              v-if="a.note"
              class="mt-1 block whitespace-pre-line text-toned"
            >{{ a.note }}</span>
          </td>
          <td class="px-4 py-2.5 whitespace-nowrap">
            {{ a.actor }}
          </td>
          <td class="px-4 py-2.5 whitespace-nowrap text-toned">
            {{ formatDay(a.created_at) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
