<script setup lang="ts">
/*
 * Issue page header (docs/design-drafts/issues.md): rank as the eyebrow, the issue name in the display
 * face (the reader's own name, with the official CRS name under it, or the official name), Rename,
 * which bills are filed here and how, the 2026 / Career switch, "Add to your issues" and Share.
 */
import type { IssueSource } from '#shared/types/issue'
import { CURRENT_CYCLE } from '#shared/utils/period'
import type { Issue } from '~/utils/issues'
import { ISSUES, issueRank, MAX_ISSUE_NAME, MAX_ISSUES, officialName } from '~/utils/issues'

const props = defineProps<{
  issue: Issue
  scope?: string | null
  scopeSource?: IssueSource | null
  cycle: number | null
}>()
const emit = defineEmits<{ cycle: [number | null] }>()

const { settings, save } = useSettings()
const { ownName, displayName, rename, revert, askAboutName, answerRecommended } = useIssueNames()
const slug = computed(() => props.issue.slug)
const name = computed(() => displayName(props.issue))
const official = computed(() => officialName(props.issue))
const renamed = computed(() => ownName(slug.value) !== null)

const renaming = ref(false)
const draft = ref('')
watch(renaming, (open) => {
  if (open) draft.value = name.value
})
function saveName() {
  rename(props.issue, draft.value)
  renaming.value = false
}
function useOfficial() {
  revert(props.issue)
  renaming.value = false
}

const rank = computed(() => issueRank(slug.value))
const eyebrow = computed(() => (rank.value ? `Issue · ${rank.value} of ${ISSUES.length} in Pew Research Center's ranking` : 'Issue · More issues'))

const tracked = computed(() => settings.value.issues.includes(slug.value))
const full = computed(() => !tracked.value && settings.value.issues.length >= MAX_ISSUES)
/** Only the v1 lenses can be a reader's issue for now (settings keep v1 slugs only). */
const trackable = computed(() => rank.value !== null)
const fullReason = `You follow ${MAX_ISSUES} issues. Remove one in Settings to add this one.`
const fullReasonId = useId()

function toggle() {
  if (tracked.value) save({ issues: settings.value.issues.filter(s => s !== slug.value) })
  else if (!full.value) save({ issues: [...settings.value.issues, slug.value] })
}

/** How long the Share button shows 'Link copied' after copying. */
const COPIED_MS = 2000
const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: name.value, url })
    else {
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), COPIED_MS)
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
      <div class="mt-1.5 flex flex-wrap items-end gap-x-2 gap-y-1">
        <h1 class="font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
          {{ name }}
        </h1>
        <UPopover
          v-model:open="renaming"
          :content="{ side: 'bottom', align: 'start' }"
        >
          <UButton
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            label="Rename"
            class="mb-1.5"
          />
          <template #content>
            <form
              class="grid w-80 max-w-[calc(100vw-32px)] gap-3 p-3 text-sm"
              @submit.prevent="saveName"
            >
              <UFormField
                label="Your name for this issue"
                :help="`Saved in this browser only. The official name, ${official}, still shows under it.`"
              >
                <UInput
                  v-model="draft"
                  :maxlength="MAX_ISSUE_NAME"
                  autofocus
                  class="w-full"
                />
              </UFormField>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <UButton
                  v-if="renamed"
                  color="neutral"
                  variant="link"
                  class="px-0 underline"
                  label="Use the official name"
                  @click="useOfficial"
                />
                <span v-else />
                <UButton
                  type="submit"
                  label="Save"
                />
              </div>
            </form>
          </template>
        </UPopover>
      </div>
      <div
        v-if="askAboutName(issue)"
        class="mt-3 flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-elevated px-3 py-2 text-sm"
        role="group"
        aria-label="Recommended name"
      >
        <span class="min-w-0 flex-1">Research on this topic recommends the name "{{ issue.recommended }}". Use it in place of your name?</span>
        <UButton
          size="sm"
          :label="`Use ${issue.recommended}`"
          @click="answerRecommended(issue, 'used')"
        />
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          label="Keep my name"
          @click="answerRecommended(issue, 'kept')"
        />
      </div>
      <p
        v-if="renamed"
        class="mt-1 text-sm text-muted"
      >
        Official name: {{ official }}
        <UButton
          color="neutral"
          variant="link"
          size="xs"
          class="px-1 underline"
          label="Use it"
          @click="useOfficial"
        />
      </p>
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
          :text="full ? fullReason : undefined"
          :disabled="!full"
        >
          <UButton
            :icon="tracked ? 'i-lucide-check' : 'i-lucide-plus'"
            :label="tracked ? 'In your issues' : 'Add to your issues'"
            :color="tracked ? 'primary' : 'neutral'"
            :variant="tracked ? 'soft' : 'outline'"
            :aria-pressed="tracked"
            :aria-disabled="full || undefined"
            :aria-describedby="full ? fullReasonId : undefined"
            @click="toggle"
          />
        </UTooltip>
        <span
          v-if="trackable && full"
          :id="fullReasonId"
          class="sr-only"
        >{{ fullReason }}</span>
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-share-2'"
          color="neutral"
          variant="ghost"
          square
          :aria-label="copied ? 'Link copied' : 'Share'"
          :title="copied ? 'Link copied' : 'Share'"
          @click="share"
        />
        <span
          class="sr-only"
          aria-live="polite"
        >{{ copied ? 'Link copied' : '' }}</span>
      </div>
    </div>
  </div>
</template>
