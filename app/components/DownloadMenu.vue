<script setup lang="ts">
/*
 * Download button and its menu: the CSV files this page offers (app/utils/exports). The files are built in
 * the browser when picked. Shows nothing when the page has no rows to download.
 */
import type { DropdownMenuItem } from '@nuxt/ui'
import { BYTE_ORDER_MARK, type CsvFile } from '~/utils/csv'

const props = defineProps<{
  files: CsvFile[]
  /** What the files leave out, when they leave something out. */
  note?: string
}>()

const toast = useToast()
const building = ref(false)

const items = computed<DropdownMenuItem[][]>(() => [
  [{ type: 'label', label: 'Download CSV' }],
  props.files.map(file => ({ label: file.label, description: file.detail, icon: 'i-lucide-file-spreadsheet', onSelect: () => save(file) }))
])

async function save(file: CsvFile) {
  building.value = true
  try {
    const text = await file.build()
    downloadBlob(new Blob([BYTE_ORDER_MARK, text], { type: 'text/csv;charset=utf-8' }), file.fileName)
  } catch {
    toast.add({ title: 'The file could not be made', description: 'Some rows did not load. Try again in a moment.', color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    building.value = false
  }
}
</script>

<template>
  <div
    v-if="files.length"
    class="contents"
  >
    <UDropdownMenu
      :items="items"
      :content="{ align: 'end' }"
      :ui="{ content: 'w-80 max-w-[calc(100vw-2rem)]' }"
    >
      <UButton
        icon="i-lucide-download"
        color="neutral"
        variant="ghost"
        square
        aria-label="Download CSV"
        title="Download CSV"
        :loading="building"
      />
      <template #content-bottom>
        <p class="border-t border-default px-3 py-2 text-xs text-muted">
          Each row carries its data date and filing ID. {{ note }}
        </p>
      </template>
    </UDropdownMenu>
    <span
      class="sr-only"
      role="status"
    >{{ building ? 'Making the file' : '' }}</span>
  </div>
</template>
