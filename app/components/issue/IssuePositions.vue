<script setup lang="ts">
/*
 * Positions on file for the issue: every approved tag with its group, bill, stance, source,
 * and the date it was last checked against the source (PLAN.md, Tag pipeline). A "Re-checking"
 * pill shows while a tag's source is being re-verified. Links to the suggestion form.
 */
import type { IssuePage, IssueTag } from '#shared/types/issue'
import { formatDate } from '~/utils/format'

const props = defineProps<{ page: IssuePage }>()

const billOf = (key: string) => props.page.bills.find(b => b.key === key)
const groupOf = (key: string) => props.page.groups.find(g => g.key === key)
const rows = computed(() => [...props.page.tags].sort((a, b) =>
  (groupOf(a.group)?.name ?? '').localeCompare(groupOf(b.group)?.name ?? '') || a.bill.localeCompare(b.bill)))
const rechecking = (t: IssueTag) => t.verification !== 'confirmed'
</script>

<template>
  <section
    class="mt-10"
    aria-labelledby="h-pos"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-pos"
        class="sec-title"
      >
        Positions on file
        <StampInfo
          label="About positions"
          note="Each position is a group's stated stance on a bill, with the source it comes from. Positions are checked against their sources when the source changes and at least every 30 days."
        />
      </h2>
      <UButton
        to="/suggest"
        icon="i-lucide-message-square-plus"
        color="neutral"
        variant="outline"
        size="sm"
        label="Suggest a position or report an error"
      />
    </div>
    <div class="card overflow-x-auto p-0">
      <table class="w-full border-collapse text-sm">
        <caption class="sr-only">
          Positions on file for {{ page.name }}
        </caption>
        <thead>
          <tr class="border-b border-default text-left text-xs text-muted">
            <th
              scope="col"
              class="px-4 py-2 font-medium"
            >
              Group
            </th>
            <th
              scope="col"
              class="px-4 py-2 font-medium"
            >
              Position
            </th>
            <th
              scope="col"
              class="px-4 py-2 font-medium max-md:hidden"
            >
              Source
            </th>
            <th
              scope="col"
              class="px-4 py-2 font-medium max-md:hidden"
            >
              Checked
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="t in rows"
            :key="`${t.group}-${t.bill}`"
            class="border-b border-default align-top last:border-b-0"
          >
            <td class="px-4 py-3">
              <div class="flex items-center gap-2">
                <RecordCommitteeAvatar
                  :name="groupOf(t.group)?.name ?? t.group"
                  size="sm"
                />
                <div class="min-w-0">
                  <div class="font-medium">
                    {{ groupOf(t.group)?.name }}
                  </div>
                  <div class="font-mono text-xs text-muted">
                    {{ groupOf(t.group)?.committees.map(c => c.committeeId).join(', ') }}
                  </div>
                </div>
              </div>
            </td>
            <td class="px-4 py-3">
              <span
                class="mr-1.5 inline-block rounded-sm px-1.5 text-xs font-semibold"
                :class="t.stance === 'supports' ? 'bg-(--pt-success-tint)' : 'bg-(--pt-critical-tint)'"
              >{{ t.stance === 'supports' ? 'Supports' : 'Opposes' }}</span>
              <span class="font-mono text-xs">{{ billOf(t.bill)?.number }}</span>
              <div class="text-xs text-toned">
                {{ billOf(t.bill)?.title }}
              </div>
              <blockquote
                v-if="t.excerpt"
                class="mt-1.5 border-l-2 border-default pl-2 text-xs text-toned"
              >
                "{{ t.excerpt }}"
              </blockquote>
              <div class="mt-1.5 text-xs md:hidden">
                <a
                  :href="t.source.url"
                  target="_blank"
                  rel="noopener"
                  class="underline"
                >{{ t.source.label }}</a><span v-if="t.source.date">, {{ formatDate(t.source.date) }}</span>
                · Checked {{ formatDate(t.checkedOn) }}
              </div>
            </td>
            <td class="px-4 py-3 max-md:hidden">
              <a
                :href="t.source.url"
                target="_blank"
                rel="noopener"
                class="underline"
              >{{ t.source.label }}</a>
              <div
                v-if="t.source.date"
                class="text-xs text-muted"
              >
                {{ formatDate(t.source.date) }}
              </div>
              <a
                v-if="t.archivedUrl"
                :href="t.archivedUrl"
                target="_blank"
                rel="noopener"
                class="text-xs underline"
              >Archived copy</a>
            </td>
            <td class="px-4 py-3 whitespace-nowrap max-md:hidden">
              {{ formatDate(t.checkedOn) }}
              <div>
                <span
                  v-if="rechecking(t)"
                  class="mt-1 inline-block rounded-full bg-warning-tint px-2 py-px text-xs font-medium"
                >Re-checking</span>
                <span
                  v-else
                  class="mt-1 inline-block rounded-full bg-(--pt-success-tint) px-2 py-px text-xs font-medium"
                >Matches source</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
