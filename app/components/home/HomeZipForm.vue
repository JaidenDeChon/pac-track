<script setup lang="ts">
/*
 * ZIP code entry for the reader's own officials. Used on the home page and on /settings.
 * The ZIP code is saved in the browser and never sent (composables/useHomePlace.ts).
 */
import { parseQuery } from '#shared/utils/search'
import { ZIP_INPUT_LENGTH } from '#shared/utils/seats'
import type { SaveZipResult } from '~/composables/useHomePlace'

/** Not sent when saving takes this form off the page; a page that swaps it out watches the place instead. */
const emit = defineEmits<{ saved: [] }>()

const { save } = useHomePlace()
const input = useTemplateRef<{ inputRef: HTMLInputElement | null }>('input')
const zip = ref('')
const error = ref<string>()
const pending = ref(false)

const MESSAGES: Record<Exclude<SaveZipResult, 'saved'>, string> = {
  unknown: 'No House district is on file for this ZIP code. Some ZIP codes are only for P.O. boxes or one building. Try the ZIP code of a street address near you.',
  failed: 'Districts could not be loaded. Try again.'
}

async function submit() {
  const parsed = parseQuery(zip.value)
  if (parsed.kind !== 'zip') {
    error.value = 'Enter a 5-digit ZIP code.'
    return focus()
  }
  pending.value = true
  const result = await save(parsed.zip)
  pending.value = false
  if (result === 'saved') return emit('saved')
  error.value = MESSAGES[result]
  focus()
}

function focus() {
  input.value?.inputRef?.focus()
}
defineExpose({ focus })
</script>

<template>
  <form
    novalidate
    @submit.prevent="submit"
  >
    <UFormField
      label="ZIP code"
      :error="error"
      help="Saved in this browser only. Your full ZIP code is never sent to pac-track."
    >
      <div class="flex gap-2">
        <UInput
          ref="input"
          v-model="zip"
          inputmode="numeric"
          autocomplete="postal-code"
          :maxlength="ZIP_INPUT_LENGTH"
          size="lg"
          class="w-32"
          @update:model-value="error = undefined"
        />
        <UButton
          type="submit"
          color="neutral"
          variant="outline"
          size="lg"
          label="Save"
          :loading="pending"
        />
      </div>
    </UFormField>
  </form>
</template>
