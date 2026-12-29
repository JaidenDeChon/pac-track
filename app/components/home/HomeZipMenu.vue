<script setup lang="ts">
/* Changes or removes the saved ZIP code, from the head of the "Your officials" page. */
const emit = defineEmits<{ removed: [] }>()

const { clear } = useHomePlace()
const open = ref(false)

function remove() {
  open.value = false
  clear()
  emit('removed')
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ side: 'bottom', align: 'end' }"
  >
    <UButton
      icon="i-lucide-map-pin"
      color="neutral"
      variant="outline"
      label="Change ZIP code"
    />
    <template #content>
      <div class="w-80 max-w-[calc(100vw-2rem)] space-y-3 p-4">
        <HomeZipForm @saved="open = false" />
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          label="Remove ZIP code"
          class="-ml-2.5"
          @click="remove"
        />
      </div>
    </template>
  </UPopover>
</template>
