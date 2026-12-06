<script lang="ts">
	import { TICKET_PRIORITIES, parseTags } from '#lib/queue';
	import { api } from '#lib/api-client';

	let {
		clients,
		onclose,
		oncreated
	}: {
		clients: Array<{ id: string; name: string }>;
		onclose: () => void;
		oncreated: (ticketId: string) => void;
	} = $props();

	// New-ticket modal (the legacy TicketForm port): client + priority
	// + subject + tags + first message → POST /v1/tickets, then the
	// frame jumps to the created ticket.
	// svelte-ignore state_referenced_locally — form draft seeded once from a
// fresh prop: the frame refetches clients on every open and re-instantiates
// the modal, and a derived field would track its source mid-edit
let clientId = $state(clients[0]?.id ?? '');
	let subject = $state('');
	let priority = $state('normal');
	let tags = $state('');
	let body = $state('');
	let submitting = $state(false);
	let error = $state('');

	const disabled = $derived(
		submitting || clientId === '' || subject.trim() === ''
	);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (disabled) return;
		submitting = true;
		error = '';
		try {
			const row = await api.createTicket({
				clientId,
				subject: subject.trim(),
				priority: priority as (typeof TICKET_PRIORITIES)[number],
				tags: parseTags(tags),
				body: body.trim()
			});
			oncreated(row.id);
		} catch (err: unknown) {
			error =
				err instanceof Error && err.message
					? err.message
					: 'failed to create ticket';
			submitting = false;
		}
	}
</script>

<div class="modal-scrim" onclick={onclose}>
	<form class="modal" onsubmit={submit} onclick={(event) => event.stopPropagation()}>
		<div class="modal-title">new ticket</div>
		<div class="modal-grid">
			<label>
				<span>client</span>
				<select bind:value={clientId}>
					{#each clients as client (client.id)}
						<option value={client.id}>{client.name}</option>
					{/each}
				</select>
			</label>
			<label>
				<span>priority</span>
				<select bind:value={priority}>
					{#each TICKET_PRIORITIES as value (value)}
						<option value={value}>{value}</option>
					{/each}
				</select>
			</label>
		</div>
		<label>
			<span>subject</span>
			<input bind:value={subject} placeholder="short summary" autofocus />
		</label>
		<label>
			<span>tags</span>
			<input bind:value={tags} placeholder="comma, separated" />
		</label>
		<label>
			<span>message</span>
			<textarea bind:value={body} rows="4" placeholder="what is going on?"></textarea>
		</label>
		{#if error}
			<p class="modal-error">{error}</p>
		{/if}
		<div class="modal-actions">
			<button type="button" class="ghost" onclick={onclose}>cancel</button>
			<button type="submit" class="modal-create" disabled={disabled}>
				create
			</button>
		</div>
	</form>
</div>
