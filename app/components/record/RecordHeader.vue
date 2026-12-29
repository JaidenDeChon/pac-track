<script setup lang="ts">
/*
 * Profile header shared by the Record and PAC money pages (DESIGN.md, Official record page):
 * portrait or initials with the party line, office, name, party and status, the period switch,
 * the two tabs, and the "Records in doubt" box.
 */
import type { OfficialRecord } from '#shared/types/official'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { isoToday, officialProfile, partyInfo, personInitials, STATUS_LABELS } from '~/utils/record'

const props = defineProps<{
  record: OfficialRecord
  cycle: number | null
  tab: 'record' | 'pac-money'
}>()
const emit = defineEmits<{ cycle: [number | null] }>()

const route = useRoute()
const today = isoToday()
const profile = computed(() => officialProfile(props.record, today))
const partyCls = computed(() => partyInfo(profile.value.party).cls)

const tabs = computed(() => [
  { key: 'record', label: 'Record', to: { path: `/officials/${props.record.person.slug}`, query: route.query } },
  { key: 'pac-money', label: 'PAC money', to: { path: `/officials/${props.record.person.slug}/pac-money`, query: route.query } }
])

const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: props.record.person.full_name, url })
    else {
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), 2000)
    }
  } catch {
    // Dismissed share sheet or blocked clipboard: nothing to do.
  }
}
</script>

<template>
  <div>
    <div
      class="rec-hero grid items-end gap-6 pt-7 pb-5"
      :class="partyCls"
    >
      <div
        class="portrait relative grid aspect-square w-full place-items-center overflow-hidden rounded-md border-b-4 border-(--party) bg-elevated"
        role="img"
        :aria-label="`Initials of ${record.person.full_name}; no portrait on file`"
      >
        <span class="font-display text-[clamp(40px,6vw,64px)] text-muted">{{ personInitials(record.person.first_name, record.person.last_name) }}</span>
      </div>
      <div class="grid min-w-0 gap-2.5">
        <div>
          <div class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
            {{ profile.eyebrow }}
          </div>
          <h1 class="mt-1.5 font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
            {{ record.person.full_name }}
          </h1>
          <div class="mt-2 flex flex-wrap items-center gap-1.5">
            <PartyChip :party="profile.party" />
            <span class="status-pill">{{ STATUS_LABELS[profile.status] }}</span>
            <span
              v-if="profile.since"
              class="status-pill"
            >Since {{ profile.since }}</span>
            <span
              v-if="profile.onBallot"
              class="status-pill"
            >On {{ CURRENT_CYCLE }} ballot</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <UFieldGroup
            role="group"
            aria-label="Period"
          >
            <UButton
              :label="String(CURRENT_CYCLE)"
              :color="cycle === CURRENT_CYCLE ? 'primary' : 'neutral'"
              :variant="cycle === CURRENT_CYCLE ? 'solid' : 'outline'"
              :aria-pressed="cycle === CURRENT_CYCLE"
              @click="emit('cycle', CURRENT_CYCLE)"
            />
            <UButton
              label="Career"
              :color="cycle === null ? 'primary' : 'neutral'"
              :variant="cycle === null ? 'solid' : 'outline'"
              :aria-pressed="cycle === null"
              @click="emit('cycle', null)"
            />
          </UFieldGroup>
          <div class="flex items-center gap-1">
            <CompareLink
              type="officials"
              :slug="record.person.slug"
              :cycle="cycle"
            />
            <UButton
              :icon="copied ? 'i-lucide-check' : 'i-lucide-share-2'"
              color="neutral"
              variant="ghost"
              square
              :aria-label="copied ? 'Link copied' : 'Share'"
              :title="copied ? 'Link copied' : 'Share'"
              @click="share"
            />
          </div>
        </div>
      </div>
    </div>

    <nav
      class="flex gap-1 border-b border-default"
      :aria-label="record.person.full_name"
    >
      <NuxtLink
        v-for="t in tabs"
        :key="t.key"
        :to="t.to"
        class="-mb-px border-b-2 px-3 py-2 text-sm font-semibold no-underline"
        :class="t.key === tab ? 'border-(--pt-ink) text-default' : 'border-transparent text-muted hover:text-default'"
        :aria-current="t.key === tab ? 'page' : undefined"
      >
        {{ t.label }}
      </NuxtLink>
    </nav>

    <LinkDoubts :doubts="record.doubts" />
  </div>
</template>

<style scoped>
.rec-hero { grid-template-columns: 168px minmax(0, 1fr); }
@media (max-width: 640px) {
  .rec-hero { grid-template-columns: 96px minmax(0, 1fr); gap: 16px; }
}
.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--pt-rule);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--pt-ink-2);
}
</style>
