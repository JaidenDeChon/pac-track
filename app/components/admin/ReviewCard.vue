<script setup lang="ts">
/*
 * One item to review: what it is and when it came in, the item itself, what was decided before, and the
 * decisions open now with an optional note. Decisions are sent with the status shown here, so an item
 * someone else settled meanwhile is not decided twice.
 */
import type { Decision } from '~/composables/useAdmin'

const props = defineProps<{
  queue: DecisionQueue
  id: string
  status: string
  eyebrow: string
  /** "Dec 20, 2026" */
  date: string
  title?: string
  reviewed?: { by: string | null, on: string | null, note: string | null }
  /** Said beside the note field, when readers can see the note. */
  noteHint?: string
  /** Why a decision is not open yet, by the status it would set. */
  blocked?: Record<string, string>
  /** Overrides how the current status reads. */
  statusText?: string
  decide: (decision: Decision, done: string) => Promise<void>
}>()

const moves = computed(() => movesFrom(props.queue, props.status))
const reasons = computed(() => moves.value.map(m => props.blocked?.[m.to]).filter(Boolean))
const noteOpen = ref(false)
const note = ref('')
const busy = ref<string | null>(null)

async function choose(move: ReviewMove) {
  busy.value = move.to
  try {
    await props.decide({ queue: props.queue, id: props.id, from: props.status, to: move.to, note: note.value.trim() || undefined }, move.done)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <article class="rounded-md border border-default bg-default">
    <header class="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-default px-4 py-2.5">
      <span class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{{ eyebrow }}</span>
      <span class="text-xs text-muted">{{ date }}</span>
    </header>
    <div class="space-y-3 px-4 py-3.5 text-sm">
      <h2
        v-if="title"
        class="font-heading text-lg leading-snug"
      >
        {{ title }}
      </h2>
      <slot />
      <p
        v-if="reviewed?.on"
        class="border-t border-default pt-3 text-toned"
      >
        <span class="font-semibold text-default">{{ statusText ?? statusLabel(status) }}</span>
        by {{ reviewed.by ?? 'a former admin' }}, {{ reviewed.on }}
        <span
          v-if="reviewed.note"
          class="mt-1 block whitespace-pre-line"
        >{{ reviewed.note }}</span>
      </p>
    </div>
    <footer
      v-if="moves.length"
      class="border-t border-default px-4 py-3"
    >
      <UFormField
        v-if="noteOpen"
        label="Note"
        :hint="noteHint ?? 'Admins only'"
        class="mb-3"
      >
        <UTextarea
          v-model="note"
          :rows="2"
          :maxlength="MAX_NOTE_LENGTH"
          autoresize
          autofocus
          class="w-full"
        />
      </UFormField>
      <p
        v-for="reason in reasons"
        :key="reason"
        class="mb-2 flex items-start gap-1.5 text-sm text-toned"
      >
        <UIcon
          name="i-lucide-info"
          class="mt-0.5 size-4 shrink-0"
        />
        {{ reason }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          v-for="m in moves"
          :key="m.to"
          :label="m.label"
          :icon="m.icon"
          :color="m.main ? 'primary' : 'neutral'"
          :variant="m.main ? 'solid' : 'outline'"
          :loading="busy === m.to"
          :disabled="busy !== null || Boolean(blocked?.[m.to])"
          @click="choose(m)"
        />
        <UButton
          v-if="!noteOpen"
          label="Add a note"
          icon="i-lucide-pencil-line"
          color="neutral"
          variant="ghost"
          class="ms-auto"
          @click="noteOpen = true"
        />
      </div>
    </footer>
  </article>
</template>
