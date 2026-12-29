<script setup lang="ts">
/*
 * Donor page header (DESIGN.md, Donor page): square ink tile with the committee's initials
 * (no party line), kind as the eyebrow, name in the display face, FEC ID in mono, and an ⓘ with
 * the connected organization, designation and the registration stamp. Period switch and Share.
 */
import type { DonorProfile } from '#shared/types/donor'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { DONOR_KIND_SINGULAR, designationLabel, orgTypeLabel, registeredIn } from '~/utils/donor'
import { committeeTypeLabel } from '~/utils/money'
import { initialsOf, titleCaseName } from '~/utils/record'

const props = defineProps<{
  profile: DonorProfile
  cycle: number | null
}>()
const emit = defineEmits<{ cycle: [number | null] }>()

const c = computed(() => props.profile.committee)
const name = computed(() => titleCaseName(c.value.name))
const connected = computed(() => c.value.connected_org && c.value.connected_org.trim().toUpperCase() !== 'NONE' ? titleCaseName(c.value.connected_org) : null)
const facts = computed(() => [
  { label: 'FEC type', value: committeeTypeLabel(c.value.committee_type) },
  { label: 'Designation', value: designationLabel(c.value.designation) },
  { label: 'Connected organization', value: connected.value },
  { label: 'Organization type', value: orgTypeLabel(c.value.org_type) }
].filter(f => f.value))
const note = computed(() => facts.value.map(f => `${f.label}: ${f.value}.`).join(' '))
const pills = computed(() => [registeredIn(c.value.state), orgTypeLabel(c.value.org_type)].filter(Boolean) as string[])

const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: name.value, url })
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

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <div class="donor-hero grid items-end gap-6 border-b border-default pt-7 pb-5">
    <div
      class="grid aspect-square w-full place-items-center rounded-md bg-inverted"
      role="img"
      :aria-label="`Initials of ${name}; no logo on file`"
    >
      <span class="font-display text-[clamp(36px,5.5vw,58px)] text-inverted">{{ initialsOf(c.name) }}</span>
    </div>
    <div class="grid min-w-0 gap-2.5">
      <div>
        <div class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          {{ DONOR_KIND_SINGULAR[c.kind] }}
        </div>
        <h1 class="mt-1.5 font-display text-[clamp(28px,4.6vw,44px)] leading-[1.08] font-normal text-balance">
          {{ name }}
        </h1>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            v-if="c.fec_id"
            class="status-pill font-mono"
          >{{ c.fec_id }}</span>
          <span
            v-for="p in pills"
            :key="p"
            class="status-pill"
          >{{ p }}</span>
          <StampInfo
            :label="`About ${name}`"
            :title="name"
            :note="note"
            :stamps="[{ asOf: c.as_of, source: c.source_filing_id ? `FEC filing ${c.source_filing_id}` : 'FEC committee master file (Form 1)' }]"
            :link="c.fec_id ? { label: 'Committee page on fec.gov', url: `https://www.fec.gov/data/committee/${c.fec_id}/` } : undefined"
          />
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
            type="donors"
            :slug="c.slug"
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
</template>

<style scoped>
.donor-hero { grid-template-columns: 148px minmax(0, 1fr); }
@media (max-width: 640px) {
  .donor-hero { grid-template-columns: 88px minmax(0, 1fr); gap: 16px; }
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
