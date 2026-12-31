// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    // Shell and record-page classes are defined in each component's scoped <style>, which the Tailwind class check cannot see.
    'better-tailwindcss/no-unknown-classes': ['error', {
      ignore: ['^(site-head|bar|menu-btn|search|results|search-btn|search-open|scrolled|open|collapsed|kbd|side-nav|drawer-head|links|lbl|nav-foot|seg|foot-link|collapse-btn|scrim|shell|content|p-(dem|rep|oth)|donut|donut-lg|slice|dim|legend-row|on|rec-hero|portrait|status-pill|overview|wide|facts|figs|glance|ind|emp|src|state|home|b[0-5]|bar-row|two|filters|party-toggle|dir|sort-btn|sort-icon|c-name|fig|fig-shown|grp|empty-r)$',
        // Timeline (components/timeline): pt- classes and their is- states, styled in scoped CSS.
        '^(pt-[a-z-]+|is-(major|minor|notable|passed|active|pinned|alt|current|hidden|reading|scrubbing|in))$',
        // Home page of a reader with a saved ZIP code (components/home, pages/index.vue).
        '^home-[a-z-]+$']
    }]
  }
})
