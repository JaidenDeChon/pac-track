<script setup lang="ts">
/** Admin sign-in. Accounts are made by the maintainer; there is no sign-up. */
const { signIn } = useAdmin()

const email = ref('')
const password = ref('')
const problem = ref<string | null>(null)
const busy = ref(false)

async function submit() {
  busy.value = true
  problem.value = await signIn(email.value, password.value)
  password.value = ''
  busy.value = false
}
</script>

<template>
  <div class="mx-auto max-w-sm pt-10">
    <svg
      class="size-7 fill-brass"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.1L12 17.6 5.7 21.3l1.7-7.1L2 9.5l7.1-.6z" />
    </svg>
    <PageHeader
      title="Admin sign-in"
      class="-mt-4"
    />
    <form
      class="space-y-4 rounded-md border border-default bg-default p-5"
      @submit.prevent="submit"
    >
      <UFormField
        label="Email"
        name="email"
      >
        <UInput
          v-model="email"
          type="email"
          name="email"
          autocomplete="username"
          required
          class="w-full"
        />
      </UFormField>
      <UFormField
        label="Password"
        name="password"
      >
        <UInput
          v-model="password"
          type="password"
          name="password"
          autocomplete="current-password"
          required
          class="w-full"
        />
      </UFormField>
      <UAlert
        v-if="problem"
        color="error"
        variant="soft"
        icon="i-lucide-circle-alert"
        :title="problem"
        role="alert"
      />
      <UButton
        type="submit"
        label="Sign in"
        block
        :loading="busy"
      />
    </form>
  </div>
</template>
