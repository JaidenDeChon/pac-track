<script setup lang="ts">
/* The Embed tab of the Share dialog: the colors, the code to paste, and the embed as another site would show it. */
import { DEFAULT_THEME, EMBED_THEME_LABEL, EMBED_THEMES, EMBED_WIDTH, embedCode, themedPath, type EmbedTheme, type PageEmbed } from '~/utils/embeds'

const props = defineProps<{ embed: PageEmbed }>()

const CODE_ROWS = 4
const THEME_ITEMS = EMBED_THEMES.map(value => ({ value, label: EMBED_THEME_LABEL[value] }))

const siteUrl = useSiteUrl()
const theme = ref<EmbedTheme>(DEFAULT_THEME)
const path = computed(() => themedPath(props.embed, theme.value))
</script>

<template>
  <div class="grid gap-4">
    <UFormField label="Colors">
      <USelect
        v-model="theme"
        :items="THEME_ITEMS"
        class="w-full sm:w-64"
      />
    </UFormField>
    <CopyField
      label="Code to paste into a web page"
      :text="embedCode(siteUrl, embed, theme)"
      :rows="CODE_ROWS"
    >
      <UButton
        :to="path"
        target="_blank"
        external
        icon="i-lucide-external-link"
        label="Open the embed"
        color="neutral"
        variant="outline"
      />
    </CopyField>
    <p class="text-sm text-muted">
      The figures update on their own. The period stays the one shown here.
    </p>
    <iframe
      :src="path"
      :title="embed.title"
      :width="EMBED_WIDTH"
      :height="embed.height"
      class="mx-auto max-w-full border-0"
    />
  </div>
</template>
