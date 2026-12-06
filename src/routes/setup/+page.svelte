<script lang="ts">
// First-run setup route (legacy App mode 'setup'): the form also renders
// from the root layout for ANY unauthenticated URL while the instance
// still needs setup (legacy renders SetupView regardless of path).
import SetupForm from '#lib/components/SetupForm.svelte';
</script>

<SetupForm />