<script setup lang="ts">
/*
 * The public form (docs/design/DESIGN.md, Suggestion form): suggest a position with its source, or report
 * something about a page. ?kind= opens it on a kind and ?page= fills in the page a report is about.
 */
import type { FormErrorEvent } from '@nuxt/ui'
import type { SuggestionErrors, SuggestionKind } from '#shared/types/suggestion'
import { parseSuggestion, SUGGESTION_LIMITS, TRAP_FIELD } from '#shared/utils/suggestions'
import {
  billOptions, emptyForm, formBody, formErrors, holderOptions, ISSUE_OTHER, ISSUE_UNSURE, readSuggestQuery, REPORT_KINDS,
  type SuggestForm
} from '~/utils/suggest'

const TITLE = 'Suggest or report'
useSeoMeta({
  title: TITLE,
  description: 'Suggest a position with its source, or report an error on pac-track. No account is needed.'
})

const MODES = [
  { value: 'tag', label: 'Suggest a position', description: 'Who supports or opposes a bill or policy, with a source.' },
  { value: 'report', label: 'Report something', description: 'An error, a logo to remove, or an official\'s response.' }
]
const STANCE_ITEMS = [
  { value: 'supports', label: 'Supports' },
  { value: 'opposes', label: 'Opposes' }
]
const ISSUE_ITEMS = [
  { value: ISSUE_UNSURE, label: 'Not sure' },
  ...ISSUES.map(i => ({ value: i.slug, label: i.name })),
  { value: ISSUE_OTHER, label: 'Another issue' }
]
const REVIEW_STEPS = [
  'A reviewer reads it and checks its source.',
  'It is marked accepted, declined or duplicate.',
  'A position that is published shows its source and its review history.'
]
const KIND_ITEMS = REPORT_KINDS.map(({ value, label }) => ({ value, label }))
const MESSAGE_ROWS = 5

const route = useRoute()
const router = useRouter()

const start = readSuggestQuery(route.query)
const form = reactive<SuggestForm>(emptyForm(start.kind, start.page))
// Left empty by people; see TRAP_FIELD.
const trap = ref('')

const isPosition = computed(() => form.kind === 'tag')
const report = computed(() => REPORT_KINDS.find(k => k.value === form.kind))
const mode = computed(() => (isPosition.value ? 'tag' : 'report'))

function setKind(kind: SuggestionKind) {
  form.kind = kind
  failure.value = ''
  formRef.value?.clear()
  tried.value = false
  router.replace({ query: { ...route.query, kind: kind === 'tag' ? undefined : kind } })
}

const formRef = useTemplateRef('formRef')
const failure = ref('')
// Errors show once the reader has tried to send, then update as they type.
const tried = ref(false)
const validateOn = computed<('input' | 'change' | 'blur')[]>(() => (tried.value ? ['input', 'change', 'blur'] : []))

const validate = (state: Partial<SuggestForm>) => formErrors(state as SuggestForm, parseSuggestion(formBody(state as SuggestForm)).errors)

async function onInvalid(event: FormErrorEvent) {
  tried.value = true
  // Fields are disabled, and cannot take focus, until the form has finished checking.
  await nextTick()
  const fields = event.errors.flatMap(({ id }) => (id ? document.getElementById(id) ?? [] : []))
  const [first] = fields.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
  const control = 'input, textarea, button'
  const target = first?.matches(control) ? first : first?.querySelector<HTMLElement>(control)
  target?.focus()
}

/** What was sent, for the confirmation. */
const sent = ref<{ label: string, text: string }[] | null>(null)
const sentPage = ref('')
const sentTitle = useTemplateRef('sentTitle')

async function send() {
  tried.value = true
  failure.value = ''
  try {
    await $fetch('/api/suggestions', { method: 'POST', body: { ...formBody(form), [TRAP_FIELD]: trap.value } })
  } catch (error) {
    const data = (error as { data?: { message?: string, data?: { errors?: SuggestionErrors } } }).data
    const errors = formErrors(form, data?.data?.errors ?? null)
    if (errors.length) formRef.value?.setErrors(errors)
    failure.value = data?.message || 'This could not be sent. Check your connection and try again.'
    return
  }
  sent.value = isPosition.value
    ? [
        { label: 'Position', text: `${form.holder_name.trim()} ${form.stance} ${form.policy.trim()}` },
        { label: 'Source', text: form.source_url.trim() }
      ]
    : [
        { label: 'Report', text: report.value?.label ?? '' },
        ...(form.page_url.trim() ? [{ label: 'Page', text: form.page_url.trim() }] : [])
      ]
  sentPage.value = start.page.startsWith('/') ? start.page : ''
  await nextTick()
  sentTitle.value?.focus()
}

function again() {
  Object.assign(form, emptyForm(form.kind))
  tried.value = false
  sent.value = null
}
</script>

<template>
  <div class="max-w-5xl">
    <PageHeader :title="TITLE" />

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10">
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
          Sent for review
        </h2>
        <dl class="mt-4 space-y-3 text-sm">
          <div
            v-for="row in sent"
            :key="row.label"
          >
            <dt class="text-xs font-semibold text-muted">
              {{ row.label }}
            </dt>
            <dd class="mt-0.5 break-words">
              {{ row.text }}
            </dd>
          </div>
        </dl>
        <div class="mt-6 flex flex-wrap gap-2">
          <UButton
            label="Send another"
            @click="again"
          />
          <UButton
            v-if="sentPage"
            :to="sentPage"
            label="Back to the page"
            color="neutral"
            variant="outline"
          />
        </div>
      </section>

      <UForm
        v-else
        ref="formRef"
        :state="form"
        :validate="validate"
        :validate-on="validateOn"
        novalidate
        class="card space-y-6"
        @submit="send"
        @error="onInvalid"
      >
        <URadioGroup
          :model-value="mode"
          :items="MODES"
          variant="card"
          orientation="horizontal"
          aria-label="What to send"
          :ui="{ fieldset: 'grid gap-2 sm:grid-cols-2', item: 'w-full has-data-[state=checked]:bg-surface-2', description: 'text-toned' }"
          @update:model-value="v => setKind(v === 'tag' ? 'tag' : REPORT_KINDS[0]!.value)"
        />

        <template v-if="isPosition">
          <UFormField
            name="holder_name"
            label="Who holds the position"
            description="An official, candidate, PAC or organization."
          >
            <SuggestPicker
              v-model="form.holder_name"
              v-model:picked="form.holder"
              :options="holderOptions"
              :maxlength="SUGGESTION_LIMITS.holder_name"
            />
          </UFormField>

          <UFormField
            name="stance"
            label="Position"
          >
            <URadioGroup
              v-model="form.stance"
              :items="STANCE_ITEMS"
              orientation="horizontal"
              :ui="{ fieldset: 'gap-x-6' }"
            />
          </UFormField>

          <UFormField
            name="policy"
            label="Bill or policy"
            description="A bill by number or title, or the policy in the source's own words."
          >
            <SuggestPicker
              v-model="form.policy"
              v-model:picked="form.bill"
              :options="billOptions"
              :maxlength="SUGGESTION_LIMITS.policy"
            />
          </UFormField>

          <div class="grid gap-6 sm:grid-cols-2">
            <UFormField
              name="issue_slug"
              label="Issue"
            >
              <USelect
                v-model="form.issue"
                :items="ISSUE_ITEMS"
                size="lg"
                class="w-full"
              />
            </UFormField>
            <UFormField
              v-if="form.issue === ISSUE_OTHER"
              name="issue_other"
              label="Name of the issue"
              help="A topic, not a person or group. Similar topics are merged into one."
            >
              <UInput
                v-model="form.issue_other"
                :maxlength="SUGGESTION_LIMITS.issue_other"
                size="lg"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField
            name="source_url"
            label="Link to the source"
            description="A page that states the position, such as a scorecard, press release or filing."
          >
            <UInput
              v-model="form.source_url"
              type="url"
              :maxlength="SUGGESTION_LIMITS.source_url"
              size="lg"
              class="w-full"
            />
          </UFormField>

          <UFormField
            name="message"
            label="Where the source states it"
            hint="Optional"
            description="A quote, a page number or a time in a video."
          >
            <UTextarea
              v-model="form.message"
              :rows="MESSAGE_ROWS"
              :maxlength="SUGGESTION_LIMITS.message"
              size="lg"
              autoresize
              class="w-full"
            />
          </UFormField>
        </template>

        <template v-else-if="report">
          <UFormField
            name="kind"
            label="What it is about"
          >
            <USelect
              :model-value="report.value"
              :items="KIND_ITEMS"
              size="lg"
              class="w-full"
              @update:model-value="setKind"
            />
          </UFormField>

          <UFormField
            name="page_url"
            label="Page"
            hint="Optional"
            description="The address of the page it is about."
          >
            <UInput
              v-model="form.page_url"
              inputmode="url"
              :maxlength="SUGGESTION_LIMITS.page_url"
              size="lg"
              class="w-full"
            />
          </UFormField>

          <UFormField
            name="message"
            :label="report.message"
          >
            <UTextarea
              v-model="form.message"
              :rows="MESSAGE_ROWS"
              :maxlength="SUGGESTION_LIMITS.message"
              size="lg"
              autoresize
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="report.source"
            name="source_url"
            label="Link to a source"
            hint="Optional"
            :description="report.source"
          >
            <UInput
              v-model="form.source_url"
              type="url"
              :maxlength="SUGGESTION_LIMITS.source_url"
              size="lg"
              class="w-full"
            />
          </UFormField>
        </template>

        <UFormField
          name="contact_email"
          label="Your email address"
          hint="Optional"
          description="Used only to follow up. Never shown on the site."
        >
          <UInput
            v-model="form.contact_email"
            type="email"
            autocomplete="email"
            :maxlength="SUGGESTION_LIMITS.contact_email"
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
          v-if="failure"
          role="alert"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="failure"
        />

        <UButton
          type="submit"
          size="lg"
          loading-auto
          :label="isPosition ? 'Send suggestion' : 'Send report'"
        />
      </UForm>

      <aside aria-labelledby="review-title">
        <h2
          id="review-title"
          class="text-xs font-semibold tracking-[0.08em] text-muted uppercase"
        >
          What happens next
        </h2>
        <ol class="mt-3 space-y-3 text-sm">
          <li
            v-for="(step, i) in REVIEW_STEPS"
            :key="step"
            class="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2"
          >
            <span
              class="font-display text-xl leading-none"
              aria-hidden="true"
            >{{ i + 1 }}</span>
            {{ step }}
          </li>
        </ol>
        <p class="mt-5 border-t border-default pt-4 text-sm text-toned">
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
      </aside>
    </div>
  </div>
</template>
