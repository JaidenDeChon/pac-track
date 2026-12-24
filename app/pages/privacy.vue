<script setup lang="ts">
// DRAFT for the maintainer's review. Not legal advice. Remove the draft alert
// and the noindex below once the text is approved.
useSeoMeta({
  title: 'Privacy',
  robots: 'noindex'
})
</script>

<template>
  <div class="max-w-3xl leading-relaxed">
    <PageHeader title="Privacy" />

    <UAlert
      color="warning"
      variant="soft"
      icon="i-lucide-file-pen-line"
      title="Draft"
      description="This policy is a draft and is not in effect."
    />

    <section
      aria-labelledby="p-reading"
      class="mt-8"
    >
      <h2
        id="p-reading"
        class="font-heading text-xl"
      >
        Reading the site
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Reading pac-track requires no account.</li>
        <li>pac-track runs no ads and no third-party analytics.</li>
        <li>Your settings (issues, race card bill rule, default period, theme, sidebar state) are saved in your browser's local storage and are not sent to pac-track. Clearing your browser's site data removes them.</li>
        <li>The site is hosted on Netlify, and its database runs on Supabase. Like any web host, they receive your IP address and browser details with each request and may keep them in server logs under their own policies.</li>
      </ul>
    </section>

    <section
      aria-labelledby="p-suggestions"
      class="mt-10"
    >
      <h2
        id="p-suggestions"
        class="font-heading text-xl"
      >
        Suggestions and reports
      </h2>
      <p class="mt-3">
        The
        <NuxtLink
          to="/suggest"
          class="underline"
        >suggestion form</NuxtLink>
        stores what you send: the kind of report, the page, the position and issue you name, the source link, your message and, if you give one, your email address. Reviewers see these. Your email address is used only to follow up on your report and is never shown on the site.
      </p>
      <p class="mt-3">
        To limit repeated submissions, the form counts how many come from one IP address in a short period. The address itself is not stored: it is turned into a one-way code that is deleted when the count starts over and is not linked to what you send.
      </p>
    </section>

    <section
      aria-labelledby="p-records"
      class="mt-10"
    >
      <h2
        id="p-records"
        class="font-heading text-xl"
      >
        People named in public records
      </h2>
      <p class="mt-3">
        Contributor names, and the details filed with them such as employer and occupation, come from public filings with the Federal Election Commission and the Arizona Secretary of State. An individual is named only when they gave $1,000 or more to one recipient in a cycle. pac-track does not sell this information or use it for solicitation or commercial purposes.
      </p>
      <FecNotice class="mt-3" />
      <p class="mt-3">
        Errors in these records can be reported as described on the
        <NuxtLink
          to="/corrections"
          class="underline"
        >Corrections</NuxtLink>
        page.
      </p>
    </section>

    <section
      aria-labelledby="p-admins"
      class="mt-10"
    >
      <h2
        id="p-admins"
        class="font-heading text-xl"
      >
        Reviewers
      </h2>
      <p class="mt-3">
        Reviewers sign in with an account managed by the maintainer. Signing in sets a session cookie for that purpose only. Approvals are recorded with the reviewer's name.
      </p>
    </section>

    <section
      aria-labelledby="p-changes"
      class="mt-10"
    >
      <h2
        id="p-changes"
        class="font-heading text-xl"
      >
        Changes to this policy
      </h2>
      <p class="mt-3">
        Changes to this policy are posted on this page with the date they take effect.
      </p>
    </section>
  </div>
</template>
