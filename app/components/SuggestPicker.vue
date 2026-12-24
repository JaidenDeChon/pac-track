<script setup lang="ts" generic="R">
/*
 * A text field that offers matching records while typing. The text is what counts; picking a record also
 * says which one it is. Editing the text after a pick drops the record.
 */
import type { SearchGroups } from '#shared/types/search'
import type { PickOption } from '~/utils/suggest'

const props = defineProps<{
  options: (groups: SearchGroups) => PickOption<R>[]
  maxlength: number
  placeholder?: string
}>()
const text = defineModel<string>({ required: true })
const picked = defineModel<R | null>('picked', { required: true })

const { groups } = useSearch(text, { places: false })
const pick = shallowRef<PickOption<R> | null>(null)

const items = computed(() => props.options(groups.value).map(option => ({
  label: option.label,
  description: option.description,
  onSelect: () => {
    pick.value = option
    picked.value = option.ref
    void caretToEnd()
  }
})))

const root = useTemplateRef('root')
/** Leaves the caret after a picked name, so typing continues it. */
async function caretToEnd() {
  await nextTick()
  const input = root.value?.querySelector('input')
  input?.setSelectionRange(input.value.length, input.value.length)
}

watch(text, (v) => {
  if (pick.value && v !== pick.value.label) {
    pick.value = null
    picked.value = null
  }
})
</script>

<template>
  <div ref="root">
    <UInputMenu
      v-model="text"
      mode="autocomplete"
      value-key="label"
      :items="items"
      ignore-filter
      :maxlength="maxlength"
      :placeholder="placeholder"
      autocomplete="off"
      size="lg"
      class="w-full"
      :ui="{ content: items.length ? '' : 'hidden', trailing: 'hidden' }"
    />
    <p
      v-if="pick"
      class="mt-1.5 flex items-center gap-1.5 text-xs text-muted"
    >
      <UIcon
        name="i-lucide-link"
        class="size-3.5 shrink-0"
      />
      Matched to a record<template v-if="pick.description">
        · {{ pick.description }}
      </template>
    </p>
  </div>
</template>
