<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';

	import InviteView from '#lib/components/InviteView.svelte';
</script>

<InviteView token={page.params.token} onSignedOut={() => void goto('/')} />
