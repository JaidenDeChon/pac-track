<script setup lang="ts">
/*
 * The error report form (docs/design/DESIGN.md, Error report form). ?page= fills in the page a report is about.
 */
import type { FormErrorEvent } from '@nuxt/ui'
import {
  emptyReport, pageFromQuery, REPORT_ENDPOINT, REPORT_LIMITS, reportBody, reportErrors, TRAP_FIELD, type ErrorReport
} from '~/utils/report'

const TITLE = 'Report an error'
useSeoMeta({
  title: TITLE,
  description: 'Report an error on pac-track. No account is needed.'
})

const MESSAGE_ROWS = 5

const page = pageFromQuery(useRoute().query.page)
const report = reactive<ErrorReport>(emptyReport(page))
const trap = ref('')

const formRef = useTemplateRef('formRef')
const failed = ref(false)
// Errors show once the reader has tried to send, then update as they type.
const tried = ref(false)
const validateOn = computed<('input' | 'change' | 'blur')[]>(() => (tried.value ? ['input', 'change', 'blur'] : []))

async function onInvalid(event: FormErrorEvent) {
  tried.value = true
  // Fields are disabled, and cannot take focus, until the form has finished checking.
  await nextTick()
  const first = event.errors[0]?.id
  if (first) document.getElementById(first)?.focus()
}

const sent = ref(false)
const sentTitle = useTemplateRef('sentTitle')

async function send() {
  failed.value = false
  try {
    await $fetch(REPORT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: reportBody(report, trap.value)
    })
  } catch {
    failed.value = true
    return
  }
  sent.value = true
  await nextTick()
  sentTitle.value?.focus()
}

function again() {
  Object.assign(report, emptyReport())
  tried.value = false
  sent.value = false
}
</script>

<template>
  <div class="max-w-2xl">
    <PageHeader :title="TITLE" />

    <section
      v-if="sent"
      class="card"
      aria-labelledby="sent-title"
    >
      <UIcon
        name="i-lucide-circle-check"
        class="size-7 text-success"
      />
      <h2
        id="sent-title"
        ref="sentTitle"
        tabindex="-1"
        class="mt-2 font-heading text-xl outline-none"
      >
        Report sent
      </h2>
      <div class="mt-6 flex flex-wrap gap-2">
        <UButton
          label="Send another"
          @click="again"
        />
        <UButton
          v-if="page"
          :to="page"
          label="Back to the page"
          color="neutral"
          variant="outline"
        />
      </div>
    </section>

    <UForm
      v-else
      ref="formRef"
      :state="report"
      :validate="() => reportErrors(report)"
      :validate-on="validateOn"
      novalidate
      class="card space-y-6"
      @submit="send"
      @error="onInvalid"
    >
      <UFormField
        name="page"
        label="Page"
        hint="Optional"
        description="The address of the page it is about."
      >
        <UInput
          v-model="report.page"
          inputmode="url"
          :maxlength="REPORT_LIMITS.page"
          size="lg"
          class="w-full"
        />
      </UFormField>

      <UFormField
        name="message"
        label="What is wrong"
      >
        <UTextarea
          v-model="report.message"
          :rows="MESSAGE_ROWS"
          :maxlength="REPORT_LIMITS.message"
          size="lg"
          autoresize
          class="w-full"
        />
      </UFormField>

      <UFormField
        name="source"
        label="Link to a source"
        hint="Optional"
        description="A page that shows the correct information, such as a filing on fec.gov."
      >
        <UInput
          v-model="report.source"
          type="url"
          :maxlength="REPORT_LIMITS.source"
          size="lg"
          class="w-full"
        />
      </UFormField>

      <UFormField
        name="email"
        label="Your email address"
        hint="Optional"
        description="Used only to follow up. Never shown on the site."
      >
        <UInput
          v-model="report.email"
          type="email"
          autocomplete="email"
          :maxlength="REPORT_LIMITS.email"
          size="lg"
          class="w-full"
        />
      </UFormField>

      <div
        class="sr-only"
        aria-hidden="true"
      >
        <input
          v-model="trap"
          type="text"
          :name="TRAP_FIELD"
          tabindex="-1"
          autocomplete="off"
        >
      </div>

      <UAlert
        v-if="failed"
        role="alert"
        color="error"
        variant="soft"
        icon="i-lucide-circle-alert"
        title="This could not be sent. Try again later."
      />

      <UButton
        type="submit"
        size="lg"
        loading-auto
        label="Send report"
      />

      <p class="border-t border-default pt-4 text-sm text-toned">
        No account is needed. Leave out personal information that the report does not need. See
        <NuxtLink
          to="/corrections"
          class="underline"
        >Corrections</NuxtLink>
        and
        <NuxtLink
          to="/privacy"
          class="underline"
        >Privacy</NuxtLink>.
      </p>
    </UForm>
  </div>
</template>
