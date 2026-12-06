<script lang="ts">
	// Bottom status bar (the legacy workspace footer port): GitHub
	// project link + version + the live presence readout on the left,
	// the instance name centered, the signed-in user's email on the
	// right. Presence is the layout's live value (SSE presence frames +
	// the self-service picker).
	let {
		presence,
		instanceName,
		userEmail
	}: {
		presence: string;
		instanceName: string | null;
		userEmail: string;
	} = $props();
</script>

<footer class="statusbar">
	<span class="sb-left">
		<a
			class="sb-github"
			href="https://github.com/Kulik-Labs-Development/kipple"
			target="_blank"
			rel="noopener noreferrer"
			aria-label="Kipple on GitHub"
		>
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
				<path
					fill="currentColor"
					d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
				/>
			</svg>
		</a>
		<span class="sb-status">
			<a class="sb-version" href="https://kippleticket.com/" target="_blank" rel="noopener noreferrer">
		kipple v0.1.0
		</a> · <span class="sb-presence">presence: {presence}</span>
		</span>
	</span>
	{#if instanceName}
		<span class="sb-instance">{instanceName}</span>
	{/if}
	<span class="sb-user">{userEmail}</span>
</footer>
