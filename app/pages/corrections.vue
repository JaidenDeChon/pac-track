<script setup lang="ts">
useSeoMeta({
  title: 'Corrections',
  description: 'How to report an error on pac-track and how corrections are made.'
})

const kinds = [
  {
    name: 'An error in a filing',
    detail: 'pac-track shows filings as the filer submitted them. A filer corrects a report by filing an amendment, which replaces the original at pac-track\'s next nightly load.'
  },
  {
    name: 'An error in how pac-track computed or matched something',
    detail: 'A wrong total, a donor match that joins two different people, or a filing linked to the wrong person. The fix is made in the code or its data sources, not in the figure itself, and is public in the project\'s change history.'
  },
  {
    name: 'A record in doubt',
    detail: 'Links between a filing and a person that may be wrong are listed on the person\'s page under "Records in doubt" for as long as the filings leave the question open.'
  }
]
</script>

<template>
  <div class="max-w-3xl leading-relaxed">
    <PageHeader title="Corrections" />

    <section
      aria-labelledby="h-report"
      class="mt-2"
    >
      <h2
        id="h-report"
        class="font-heading text-xl"
      >
        Report an error
      </h2>
      <p class="mt-3">
        Use the
        <NuxtLink
          to="/report"
          class="underline"
        >error report form</NuxtLink>.
        Include:
      </p>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>The page where the error appears.</li>
        <li>What is wrong.</li>
        <li>A link to a source that shows the correct information, such as a filing on fec.gov.</li>
      </ul>
      <p class="mt-3">
        An email address is optional. It is used only to follow up on the report and is never shown on the site. No account is needed.
      </p>
    </section>

    <section
      aria-labelledby="h-handled"
      class="mt-10"
    >
      <h2
        id="h-handled"
        class="font-heading text-xl"
      >
        How reports are handled
      </h2>
      <p class="mt-3">
        Reports go to the maintainer by email. What happens next depends on where the error is.
      </p>
      <dl class="mt-4 space-y-3">
        <div
          v-for="k in kinds"
          :key="k.name"
        >
          <dt class="font-semibold">
            {{ k.name }}
          </dt>
          <dd class="text-toned">
            {{ k.detail }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      aria-labelledby="h-log"
      class="mt-10"
    >
      <h2
        id="h-log"
        class="font-heading text-xl"
      >
        Where corrections are recorded
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Data from filings: amended filings replace the originals, and every amount shows the filing it comes from.</li>
        <li>
          Changes to how amounts are computed: in the
          <a
            href="https://github.com/JaidenDeChon/pac-track/commits/main"
            class="underline"
            target="_blank"
            rel="noopener"
          >project's change history</a>.
        </li>
      </ul>
    </section>
  </div>
</template>
