<script setup lang="ts">
/*
 * Positions on file for the issue: every tag that matched its source, with its group, bill, stance, source,
 * and the date it was last checked against the source (PLAN.md, Tag pipeline). A "Re-checking"
 * pill shows while a tag's source is being re-verified. Links to the error report form.
 *
 * A position is the group's own statement. Its connected PACs are listed under the group and
 * their giving is shown beside the statement in a separate box, never as the PAC's position
 * (Jaiden, Dec 22: "be explicit about it so that it's not misleading"). Works the same for any
 * issue page, official or reader-added, since it reads only the page's tags and committees.
 */
import type { IssuePage, IssueTag } from '#shared/types/issue'
import { formatDate, formatUsd } from '~/utils/format'
import { suggestLink } from '~/utils/suggest'
import { committeeName } from '~/utils/issue'

const props = defineProps<{ page: IssuePage }>()
const route = useRoute()

/** The PACs' own giving to members who voted on the tag's bill, when that bill has a roll call in the fixture. */
function pacGiving(t: IssueTag) {
  const bill = props.page.bills.find(b => b.key === t.bill)
  if (!bill?.moneyChamber || !bill.votes.length || bill.key !== props.page.anchorBill) return null
  const group = props.page.groups.find(g => g.key === t.group)
  return (group?.committees ?? []).map((c) => {
    const m = props.page.data.committees.find(x => x.committeeId === c.committeeId)?.toMembersByVote
    return m ? { id: c.committeeId, name: committeeName(props.page, c.committeeId), yea: m.yea, nay: m.nay } : null
  }).filter(r => !!r && (r.yea.amount || r.nay.amount))
}
const chamberWord = (t: IssueTag) => (props.page.bills.find(b => b.key === t.bill)?.moneyChamber === 'house' ? 'representatives' : 'senators')
const stamp = computed(() => [{ asOf: props.page.moneyAsOf, source: props.page.moneyFile }])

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
        :to="suggestLink('error', route.path)"
        icon="i-lucide-flag"
        color="neutral"
        variant="outline"
        size="sm"
        label="Report an error"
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
              Group and its PACs
            </th>
            <th
              scope="col"
              class="px-4 py-2 font-medium"
            >
              Group's stated position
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
                  <div class="text-xs text-muted">
                    PACs: {{ groupOf(t.group)?.committees.map(c => `${c.name} (${c.committeeId})`).join('; ') }}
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
              <p class="mt-1 text-xs text-muted">
                Statement by {{ groupOf(t.group)?.name }}, not a filing by its PACs.
              </p>
              <div
                v-if="pacGiving(t)?.length"
                class="mt-2 rounded-sm border border-dashed border-default px-2.5 py-2 text-xs"
              >
                <div class="flex items-center gap-1 font-semibold">
                  The PACs' own giving, {{ page.cycle }}
                  <StampInfo
                    label="About the PACs' own giving"
                    :note="`Direct contributions from the group's PACs to ${chamberWord(t)} serving now, by how they voted on ${billOf(t.bill)?.number}. This is what the PACs gave, shown beside the group's statement and separate from it.`"
                    :stamps="stamp"
                  />
                </div>
                <ul class="mt-1 grid gap-0.5 text-toned">
                  <li
                    v-for="g in pacGiving(t)!"
                    :key="g!.id"
                  >
                    {{ g!.name }}: {{ formatUsd(g!.yea.amount) }} to {{ g!.yea.members }} {{ chamberWord(t) }} who voted for, {{ formatUsd(g!.nay.amount) }} to {{ g!.nay.members }} who voted against
                  </li>
                </ul>
              </div>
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
