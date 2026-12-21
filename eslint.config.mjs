// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    // Shell classes are defined in each component's scoped <style>, which the Tailwind class check cannot see.
    'better-tailwindcss/no-unknown-classes': ['error', {
      ignore: ['^(site-head|bar|menu-btn|search|results|search-btn|search-open|scrolled|open|collapsed|kbd|side-nav|drawer-head|links|lbl|nav-foot|seg|foot-link|collapse|scrim|shell|content|p-(dem|rep|oth)|filters|party-toggle|dir|sort-btn|sort-icon|c-name|fig|fig-shown|grp|empty-r)$']
    }]
  }
})
