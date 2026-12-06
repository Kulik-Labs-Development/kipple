<script lang="ts">
// The /login route: the branded two-pane sign-in (legacy LoginView,
// R-04). The root layout renders the same component for any
// unauthenticated URL while the instance needs no setup (legacy App
// mode 'login').
import LoginView from '#lib/components/LoginView.svelte';
</script>

<LoginView />