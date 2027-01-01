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
        <li>If you save your ZIP code to see your officials, it stays in your browser's local storage and is not sent to pac-track. To find your districts, the site asks for every ZIP code that shares its first three digits, and then for officials by district.</li>
        <li>The site is hosted on Netlify, and its database runs on Supabase. Like any web host, they receive your IP address and browser details with each request and may keep them in server logs under their own policies.</li>
      </ul>
    </section>

    <section
      aria-labelledby="p-reports"
      class="mt-10"
    >
      <h2
        id="p-reports"
        class="font-heading text-xl"
      >
        Error reports
      </h2>
      <p class="mt-3">
        The
        <NuxtLink
          to="/report"
          class="underline"
        >error report form</NuxtLink>
        sends what you enter: the page, your message, the source link and, if you give one, your email address. Netlify, the site's host, receives the report, checks it for spam with a service named Akismet, stores it and emails it to the maintainer. Your email address is used only to follow up on your report and is never shown on the site.
      </p>
      <p class="mt-3">
        Netlify keeps each report until the maintainer deletes it.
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
      aria-labelledby="p-contact"
      class="mt-10"
    >
      <h2
        id="p-contact"
        class="font-heading text-xl"
      >
        Contact
      </h2>
      <p class="mt-3">
        Questions about this policy, or about information you sent in a report, can be sent through the
        <NuxtLink
          to="/report"
          class="underline"
        >error report form</NuxtLink>.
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
