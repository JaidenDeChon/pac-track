<script setup lang="ts">
useSeoMeta({ title: 'Settings' })

const { settings, save, reset } = useSettings()
const { place, clear } = useHomePlace()
const ready = usePageReady()

const zipForm = useTemplateRef<{ focus: () => void }>('zipForm')
const savedZip = useTemplateRef<HTMLElement>('savedZip')
const zipStatus = ref('')

// Saving or removing the ZIP code swaps what is there, so focus moves to what took its place. Reset keeps it.
watch(() => place.value?.zip, (zip) => {
  zipStatus.value = zip ? `ZIP code ${zip} saved` : 'ZIP code removed'
  if (zip) savedZip.value?.focus()
}, { flush: 'post' })

async function removeZip() {
  clear()
  await nextTick()
  zipForm.value?.focus()
}

function resetAll() {
  reset()
  clear()
}

function toggleIssue(slug: string) {
  const current = settings.value.issues
  if (current.includes(slug)) {
    if (current.length > 1) save({ issues: current.filter(s => s !== slug) })
  } else if (current.length < MAX_ISSUES) {
    save({ issues: [...current, slug] })
  }
}

const periods = [
  { value: '2026', label: '2026' },
  { value: 'career', label: 'Career' }
] as const
</script>

<template>
  <div class="max-w-2xl">
    <PageHeader title="Settings" />

    <section
      class="mt-6"
      aria-labelledby="s-issues"
    >
      <h2
        id="s-issues"
        class="font-heading text-xl"
      >
        Your issues <span class="text-sm font-medium tracking-normal text-muted">{{ settings.issues.length }} of {{ MAX_ISSUES }}</span>
      </h2>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <UButton
          v-for="issue in ISSUES"
          :key="issue.slug"
          :label="issue.name"
          :color="settings.issues.includes(issue.slug) ? 'primary' : 'neutral'"
          :variant="settings.issues.includes(issue.slug) ? 'solid' : 'outline'"
          :aria-pressed="settings.issues.includes(issue.slug)"
          :disabled="!settings.issues.includes(issue.slug) && settings.issues.length >= MAX_ISSUES"
          class="rounded-full"
          @click="toggleIssue(issue.slug)"
        />
      </div>
    </section>

    <section
      class="mt-10"
      aria-labelledby="s-card"
    >
      <h2
        id="s-card"
        class="font-heading text-xl"
      >
        Race card bill
      </h2>
      <URadioGroup
        class="mt-3"
        :model-value="settings.cardBill"
        :items="CARD_BILL_RULES"
        aria-labelledby="s-card"
        @update:model-value="v => save({ cardBill: v as CardBillRule })"
      />
    </section>

    <section
      class="mt-10"
      aria-labelledby="s-period"
    >
      <h2
        id="s-period"
        class="font-heading text-xl"
      >
        Default period
      </h2>
      <UFieldGroup class="mt-3">
        <UButton
          v-for="p in periods"
          :key="p.value"
          :label="p.label"
          :color="settings.period === p.value ? 'primary' : 'neutral'"
          :variant="settings.period === p.value ? 'solid' : 'outline'"
          :aria-pressed="settings.period === p.value"
          @click="save({ period: p.value })"
        />
      </UFieldGroup>
    </section>

    <section
      class="mt-10"
      aria-labelledby="s-zip"
    >
      <h2
        id="s-zip"
        class="mb-3 font-heading text-xl"
      >
        Your officials
      </h2>
      <div
        v-if="ready && place"
        class="flex items-center gap-3"
      >
        <span
          ref="savedZip"
          tabindex="-1"
          class="outline-none"
        >ZIP code <b class="font-semibold">{{ place.zip }}</b></span>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          label="Remove"
          aria-label="Remove ZIP code"
          @click="removeZip"
        />
      </div>
      <HomeZipForm
        v-else
        ref="zipForm"
      />
      <p
        role="status"
        class="sr-only"
      >
        {{ zipStatus }}
      </p>
    </section>

    <UButton
      class="mt-10"
      label="Reset"
      color="neutral"
      variant="ghost"
      @click="resetAll"
    />
  </div>
</template>
