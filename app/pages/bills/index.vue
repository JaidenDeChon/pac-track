<script setup lang="ts">
/* Bills index: the bills that have a page, each linking to it. */
import type { BillListItem } from '#shared/types/bill'
import { billListHref, billListMeta } from '#shared/utils/bills'
import { STATUS_LABEL } from '~/utils/bill'

useSeoMeta({ title: 'Bills & Votes', description: 'Bills in Congress with their votes, lobbying and sources.' })

const { data: bills, error } = await useFetch<BillListItem[]>('/api/bills', { key: 'bills' })
</script>

<template>
  <div>
    <PageHeader title="Bills & Votes" />
    <ul
      v-if="bills?.length"
      aria-label="Bills"
      class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-2"
    >
      <li
        v-for="b in bills"
        :key="billListHref(b)"
      >
        <NuxtLink
          :to="billListHref(b)"
          class="group card flex min-h-11 items-center justify-between gap-3 py-3 no-underline hover:bg-elevated"
        >
          <span class="min-w-0">
            <span class="block font-semibold">{{ b.short_title ?? b.title }}</span>
            <span class="block text-xs text-muted group-hover:text-toned">{{ billListMeta(b) }}</span>
          </span>
          <span class="text-sm whitespace-nowrap text-muted group-hover:text-toned">{{ STATUS_LABEL[b.status] }}</span>
        </NuxtLink>
      </li>
    </ul>
    <p
      v-else
      class="card text-sm text-muted"
    >
      {{ error ? 'Bills could not be loaded. Try again later.' : 'No bills on file.' }}
    </p>
  </div>
</template>
