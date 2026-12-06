<script lang="ts">
	import {
		queueSlaState,
		relativeTime,
		shortDate,
		statusLedClass,
		type QueueTicket
	} from '#lib/queue';

	// One queue row (the legacy QueuePane card): LED + status + number +
	// subject + updated age, the client row, and the metadata strip
	// (assignee / priority / sla / opened).
	let {
		ticket,
		clientName,
		assigneeName,
		slaEnabled,
		selected = false,
		onopen
	}: {
		ticket: QueueTicket;
		clientName: string;
		assigneeName: string;
		slaEnabled: boolean;
		/** F-17: the slide-over selection rides the accent bar (legacy
		 *  QueuePane active card). */
		selected?: boolean;
		onopen: (id: string) => void;
	} = $props();

	const sla = $derived(slaEnabled ? queueSlaState(ticket) : null);
	const slaLabel = $derived(sla === 'pending' ? 'open' : sla === 'at_risk' ? 'at risk' : sla);
	const prioHot = $derived(ticket.priority === 'high' || ticket.priority === 'urgent');
</script>

<button class="qcard" class:selected={selected} onclick={() => onopen(ticket.id)}>
	<div class="qcard-row1">
		<span class="qled {statusLedClass(ticket.status)}"></span>
		<span class="qstatus">{ticket.status}</span>
		<span class="qnum">#{ticket.number}</span>
		<span class="qsubject">{ticket.subject}</span>
		<span class="qage">{relativeTime(ticket.updatedAt)}</span>
	</div>
	<div class="qclient">{clientName}</div>
	<div class="qfields">
		<div class="qfield">
			<div class="qfield-label">assignee</div>
			<div class="qfield-value">{assigneeName}</div>
		</div>
		<div class="qfield">
			<div class="qfield-label">priority</div>
			<div class="qfield-value" class:accent={prioHot}>{ticket.priority}</div>
		</div>
		{#if sla}
			<div class="qfield">
				<div class="qfield-label">SLA</div>
				<div class="qfield-value" class:accent={sla === 'breached'}>{slaLabel}</div>
			</div>
		{/if}
		<div class="qfield">
			<div class="qfield-label">opened</div>
			<div class="qfield-value">{shortDate(ticket.createdAt)}</div>
		</div>
	</div>
</button>
