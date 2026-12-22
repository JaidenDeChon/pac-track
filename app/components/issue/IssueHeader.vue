<script setup lang="ts">
/*
 * Issue page header (docs/design-drafts/issues.md): rank as the eyebrow, the issue name in the display
 * face, which bills are filed here and how, the 2026 / Career switch, "Add to your issues" and Share.
 */
import type { IssueSource } from '#shared/types/issue'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { ISSUES, issueRank, MAX_ISSUES } from '~/utils/issues'

const props = defineProps<{
  slug: string
  name: string
  scope?: string | null
  scopeSource?: IssueSource | null
  cycle: number | null
}>()
const emit = defineEmits<{ cycle: [number | null] }>()

const { settings, save } = useSettings()
const rank = computed(() => issueRank(props.slug))
const eyebrow = computed(() => (rank.value ? `Issue · ${rank.value} of ${ISSUES.length} in Pew Research Center's ranking` : 'Issue · More issues'))

const tracked = computed(() => settings.value.issues.includes(props.slug))
const full = computed(() => !tracked.value && settings.value.issues.length >= MAX_ISSUES)
/** Only the v1 lenses can be a reader's issue for now (settings keep v1 slugs only). */
const trackable = computed(() => rank.value !== null)

function toggle() {
  if (tracked.value) save({ issues: settings.value.issues.filter(s => s !== props.slug) })
  else if (!full.value) save({ issues: [...settings.value.issues, props.slug] })
}

const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: props.name, url })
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
  <div class="grid gap-3 pt-7 pb-5">
    <div>
      <div class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
        {{ eyebrow }}
      </div>
      <h1 class="mt-1.5 font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
        {{ name }}
      </h1>
      <p
        v-if="scope"
        class="mt-2 max-w-3xl text-sm text-toned"
      >
        {{ scope }}
        <a
          v-if="scopeSource"
          :href="scopeSource.url"
          target="_blank"
          rel="noopener"
          class="underline"
        >{{ scopeSource.label }}</a>
      </p>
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
        <UTooltip
          v-if="trackable"
          :text="full ? `You follow ${MAX_ISSUES} issues. Remove one in Settings to add this one.` : undefined"
          :disabled="!full"
        >
          <UButton
            :icon="tracked ? 'i-lucide-check' : 'i-lucide-plus'"
            :label="tracked ? 'In your issues' : 'Add to your issues'"
            :color="tracked ? 'primary' : 'neutral'"
            :variant="tracked ? 'soft' : 'outline'"
            :aria-pressed="tracked"
            :disabled="full"
            @click="toggle"
          />
        </UTooltip>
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
</template>
