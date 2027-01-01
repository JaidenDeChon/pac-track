<script setup lang="ts">
/*
 * One side of the comparison: who it is, with a link to the full page and a Change button, or the
 * search field when no one is chosen. The swatch is the color of this side's bars down the page.
 * An official gets the initials tile with the party line; a donor gets the ink tile (DESIGN.md).
 */
import type { CompareType } from '#shared/utils/compare'
import { cycleParam } from '#shared/utils/period'
import type { CompareSideState } from '~/composables/useCompareSides'
import { donorName } from '~/utils/compare'
import { DONOR_KIND_SINGULAR } from '~/utils/donor'
import { initialsOf, isoToday, officialProfile, partyInfo, personInitials, STATUS_LABELS } from '~/utils/record'

const props = defineProps<{
  side: 'a' | 'b'
  type: CompareType
  loaded: CompareSideState
  /** Slug on the other side, left out of the search. */
  taken: string | null
  cycle: number | null
}>()
const emit = defineEmits<{ pick: [slug: string], retry: [] }>()

const today = isoToday()
const card = computed(() => {
  const s = props.loaded
  if (s.state !== 'ready') return null
  const query = { cycle: cycleParam(props.cycle) }
  if (s.type === 'donors') {
    const { committee } = s.profile
    return {
      name: donorName(s.profile),
      initials: initialsOf(committee.name),
      eyebrow: DONOR_KIND_SINGULAR[committee.kind],
      party: undefined,
      pills: committee.fec_id ? [committee.fec_id] : [],
      doubts: 0,
      to: { path: `/donors/${committee.slug}`, query }
    }
  }
  const { person, doubts } = s.record
  const { eyebrow, party, status } = officialProfile(s.record, today)
  return {
    name: person.full_name,
    initials: personInitials(person.first_name, person.last_name),
    eyebrow,
    party,
    pills: [STATUS_LABELS[status]],
    doubts: doubts.length,
    to: { path: `/officials/${person.slug}`, query }
  }
})

const noun = computed(() => (props.type === 'officials' ? 'official' : 'donor'))
const label = computed(() => `${props.side === 'a' ? 'First' : 'Second'} ${noun.value}`)
const message = computed(() => {
  if (props.loaded.state === 'missing') return `No ${noun.value} was found for this link.`
  return props.loaded.state === 'failed' ? `This ${noun.value} could not be loaded.` : null
})

const changing = ref(false)
const picking = ref(false)
const changeButton = useTemplateRef<{ $el: HTMLElement }>('changeButton')
function pick(slug: string) {
  picking.value = true
  emit('pick', slug)
}
// The search field goes away once the pick loads, so keyboard focus moves to the Change button.
watch(() => props.loaded, async (loaded) => {
  changing.value = false
  if (!picking.value || loaded.state !== 'ready') return
  picking.value = false
  await nextTick()
  changeButton.value?.$el.focus({ preventScroll: true })
})
</script>

<template>
  <section
    class="card grid content-start gap-3"
    :class="card ? partyInfo(card.party).cls : ''"
    :aria-label="label"
  >
    <div class="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
      <span class="flex items-center gap-1.5">
        <i
          class="size-3 rounded-[3px]"
          :class="side === 'a' ? 'bg-(--pt-chart-1)' : 'bg-(--pt-chart-3)'"
          aria-hidden="true"
        />{{ label }}
      </span>
      <UButton
        v-if="card"
        ref="changeButton"
        size="xs"
        color="neutral"
        variant="outline"
        :label="changing ? 'Cancel' : 'Change'"
        :aria-label="changing ? `Cancel changing ${card.name}` : `Change ${card.name}`"
        @click="changing = !changing"
      />
    </div>

    <div
      v-if="card"
      class="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-3 @max-xs:grid-cols-1"
    >
      <span
        class="grid aspect-square w-16 place-items-center rounded-md font-display text-2xl"
        :class="type === 'officials' ? 'border-b-4 border-(--party) bg-elevated text-muted' : 'bg-inverted text-inverted'"
        aria-hidden="true"
      >{{ card.initials }}</span>
      <div class="min-w-0">
        <p class="text-xs text-muted">
          {{ card.eyebrow }}
        </p>
        <h2 class="mt-0.5 font-heading text-lg leading-tight wrap-break-word @max-xs:text-base">
          <NuxtLink
            :to="card.to"
            class="underline decoration-(--pt-rule) hover:decoration-current"
          >{{ card.name }}</NuxtLink>
        </h2>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <PartyChip
            v-if="type === 'officials'"
            :party="card.party"
          />
          <span
            v-for="pill in card.pills"
            :key="pill"
            class="rounded-full border border-default px-2 py-0.5 text-xs font-medium text-toned"
          >{{ pill }}</span>
        </div>
        <p
          v-if="card.doubts"
          class="mt-2 text-xs text-toned"
        >
          Some linked records are in doubt. They are listed on <NuxtLink
            :to="card.to"
            class="underline"
          >the full record</NuxtLink>.
        </p>
      </div>
    </div>

    <p
      v-if="message"
      class="text-sm text-toned"
      role="status"
    >
      {{ message }}
      <UButton
        v-if="loaded.state === 'failed'"
        variant="link"
        color="neutral"
        class="px-1 underline"
        label="Try again"
        @click="emit('retry')"
      />
    </p>
    <ComparePicker
      v-if="!card || changing"
      :key="type"
      :type="type"
      :label="label"
      :taken="taken"
      :autofocus="changing"
      @pick="pick"
    />
  </section>
</template>
