<script setup lang="ts">
/*
 * Lines of two amounts with a bar on each side of the label, the first side to the left and the
 * second to the right. Bars start at the middle. By default each line has its own scale, because
 * each is a different kind of money; pass `scale` when every line is the same kind.
 * On narrow screens the label goes above its two bars.
 */
import type { Stamp } from '../StampInfo.vue'
import { barWidth, scaleOf, type CompareGroup, type CompareRow, type Pair } from '~/utils/compare'
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  names: Pair<string>
  groups: CompareGroup[]
  /** Amount a full bar stands for, the same on every line. */
  scale?: number
  /** Words for a side with nothing on file. */
  missing: string
}>()

const SIDES = [
  { key: 'a', cell: '@xl:col-start-1 @xl:flex-row', bar: 'ml-auto rounded-l-[4px] bg-(--pt-chart-1)', swatch: 'bg-(--pt-chart-1)' },
  { key: 'b', cell: 'text-right @xl:col-start-3 @xl:flex-row-reverse', bar: 'rounded-r-[4px] bg-(--pt-chart-3)', swatch: 'bg-(--pt-chart-3)' }
] as const

const width = (row: CompareRow, side: 'a' | 'b') => barWidth(row[side], props.scale ?? scaleOf([row]))
const stamps = (row: CompareRow): Stamp[] => SIDES.flatMap(({ key }) => {
  const value = row[key]
  return value ? [{ label: props.names[key], asOf: value.asOf, source: value.source }] : []
})
</script>

<template>
  <div class="card">
    <div
      class="grid grid-cols-2 gap-x-3 border-b border-default pb-3 text-sm font-semibold @xl:grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)]"
      aria-hidden="true"
    >
      <span
        v-for="s in SIDES"
        :key="s.key"
        class="flex min-w-0 items-center gap-1.5"
        :class="s.key === 'a' ? '' : 'justify-end text-right @xl:col-start-3'"
      >
        <i
          class="size-3 shrink-0 rounded-[3px]"
          :class="s.swatch"
        />
        <span class="line-clamp-2">{{ names[s.key] }}</span>
      </span>
    </div>

    <div
      v-for="group in groups"
      :key="group.key"
      class="border-b border-default py-3 last:border-0 last:pb-0"
    >
      <div
        v-if="group.title"
        class="grid grid-cols-2 items-baseline gap-x-3 text-xs text-muted @xl:grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)]"
      >
        <h3 class="col-span-2 text-center font-semibold tracking-[0.05em] uppercase @xl:col-span-1 @xl:col-start-2 @xl:row-start-1">
          {{ group.title }}
        </h3>
        <template v-if="group.covers">
          <span class="@xl:col-start-1 @xl:row-start-1">
            <span class="sr-only">{{ names.a }}: </span>{{ group.covers.a }}
          </span>
          <span class="text-right @xl:col-start-3 @xl:row-start-1">
            <span class="sr-only">{{ names.b }}: </span>{{ group.covers.b }}
          </span>
        </template>
      </div>
      <ul class="grid gap-3 pt-2">
        <li
          v-for="row in group.rows"
          :key="row.key"
          class="grid grid-cols-2 items-end gap-x-3 gap-y-1 text-sm @xl:items-center @xl:grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)]"
        >
          <div class="col-span-2 min-w-0 text-center @xl:col-span-1 @xl:col-start-2 @xl:row-start-1">
            <span class="inline-flex max-w-full items-center justify-center gap-1.5">
              <b
                v-if="row.party !== undefined"
                class="inline-grid size-[18px] shrink-0 place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
                :class="partyInfo(row.party).cls"
                :title="partyInfo(row.party).name"
              >{{ partyInfo(row.party).letter }}</b>
              <NuxtLink
                v-if="row.to"
                :to="row.to"
                class="min-w-0 wrap-break-word underline decoration-(--pt-rule) hover:decoration-current"
              >{{ row.label }}</NuxtLink>
              <span v-else>{{ row.label }}</span>
              <StampInfo
                :label="`About ${row.label}`"
                :title="row.label"
                :note="row.about"
                :stamps="stamps(row)"
              />
            </span>
            <small
              v-if="row.sub"
              class="block text-xs text-muted"
            >{{ row.sub }}</small>
          </div>
          <div
            v-for="s in SIDES"
            :key="s.key"
            class="flex min-w-0 flex-col gap-1 @xl:row-start-1 @xl:items-center @xl:gap-3"
            :class="s.cell"
          >
            <span class="@xl:w-32 @xl:shrink-0">
              <span class="sr-only">{{ names[s.key] }}: </span>
              <template v-if="row[s.key]">
                <b
                  class="font-semibold tabular-nums"
                  :title="row[s.key]!.exact"
                >{{ row[s.key]!.text }}</b>
                <small
                  v-if="row[s.key]!.note"
                  class="block text-xs text-muted"
                >{{ row[s.key]!.note }}</small>
              </template>
              <span
                v-else
                class="text-muted italic"
              >{{ missing }}</span>
            </span>
            <span
              class="h-2.5 w-full min-w-0 overflow-hidden rounded-[4px] bg-elevated @xl:flex-1"
              aria-hidden="true"
            >
              <span
                class="block h-full transition-[width] duration-(--pt-duration-motion) ease-in-out"
                :class="s.bar"
                :style="{ width: `${width(row, s.key)}%` }"
              />
            </span>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
