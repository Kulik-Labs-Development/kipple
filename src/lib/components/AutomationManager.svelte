<script lang="ts">
// Automation (legacy AutomationManager): the email-template editor (CRUD +
// preview against the selected ticket) and the rules engine (match →
// action, with a dry-run test). Tabs, 1:1 with the legacy bytes.
import { onDestroy, onMount } from 'svelte';
import { get } from 'svelte/store';
import {
	api,
	type ClientRow,
	type EmailTemplate,
	type RuleAction,
	type RuleRow,
	type RuleTestMatch,
	type StaffRow
} from '#lib/api-client';
import { RULE_EVENTS, type RuleEventName } from '#lib/shared/schemas';
import { TICKET_PRIORITIES, TICKET_STATUSES, selectedTicket } from '#lib/queue';

let {
	clients,
	staff,
	onClose,
	onChanged
}: {
	clients: ClientRow[];
	staff: StaffRow[];
	onClose: () => void;
	onChanged: () => void;
} = $props();

let tab = $state<'templates' | 'rules'>('templates');
let templates = $state<EmailTemplate[]>([]);
let rules = $state<RuleRow[]>([]);
let error = $state<string | null>(null);
let testTicket = $state('');
// the ticket selected in the queue (URL-driven; the legacy prop drill-down)
let ticketId = $state<string | null>(get(selectedTicket) ?? null);

const ACTION_LABELS: Record<RuleAction['type'], string> = {
	send_template: 'send template',
	assign: 'assign',
	add_tag: 'add tag(s)',
	set_status: 'set status',
	webhook: 'webhook'
};

function describeAction(action: RuleAction): string {
	switch (action.type) {
		case 'send_template':
			return `send template “${action.templateKey}”`;
		case 'assign':
			return `assign → ${action.userId.slice(0, 8)}…`;
		case 'add_tag':
			return `tags +${action.tags.join(' +')}`;
		case 'set_status':
			return `status → ${action.status}`;
		case 'webhook':
			return `webhook → ${action.url}`;
	}
}

function describeMatch(match: RuleRow['match']): string {
	const parts: string[] = [match.event];
	if (match.status) parts.push(`status=${match.status}`);
	if (match.fromStatus) parts.push(`from=${match.fromStatus}`);
	if (match.priority) parts.push(`priority=${match.priority}`);
	if (match.clientId) parts.push('client');
	if (match.tags?.length) parts.push(`tags=${match.tags.join(',')}`);
	if (match.staffOnly) parts.push('staff-only');
	return parts.join(' · ');
}

async function refreshAll(): Promise<void> {
	try {
		const [templateRows, ruleRows] = await Promise.all([api.listTemplates(), api.listRules()]);
		templates = templateRows;
		rules = ruleRows;
		error = null;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to load automation config';
	}
}

function fail(message: string): void {
	error = message;
}

let stopTicketWatch = selectedTicket.subscribe((id) => (ticketId = id));
onMount(() => {
	void refreshAll();
});
onDestroy(() => {
	stopTicketWatch();
});

// ------------------------------------------------------------------
// templates tab
// ------------------------------------------------------------------

interface TemplateDraft {
	name: string;
	subject: string;
	body: string;
}

// svelte-ignore state_referenced_locally — selection seeded once from the
// prop: the manager unmounts on panel switch, so the capture is by design
let selectedKey = $state<string | null>(templates[0]?.key ?? null);
let draft = $state<TemplateDraft | null>(null);
let preview = $state<{ subject: string; body: string } | null>(null);
let creating = $state(false);
let newKey = $state('');
let newName = $state('');

const selected = $derived(templates.find((t) => t.key === selectedKey) ?? null);

function selectTemplate(key: string): void {
	selectedKey = key;
	const sel = templates.find((t) => t.key === key);
	draft = sel ? { name: sel.name, subject: sel.subject, body: sel.body } : null;
	preview = null;
}

async function saveTemplate(): Promise<void> {
	if (!selected || !draft) return;
	try {
		await api.patchTemplate(selected.key, {
			name: draft.name,
			subject: draft.subject,
			body: draft.body
		});
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'template save failed');
	}
}

async function toggleEnabled(): Promise<void> {
	if (!selected) return;
	try {
		await api.patchTemplate(selected.key, { enabled: !selected.enabled });
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'template update failed');
	}
}

async function removeTemplate(): Promise<void> {
	if (!selected) return;
	if (!window.confirm(`delete template “${selected.key}”?`)) return;
	try {
		await api.deleteTemplate(selected.key);
		selectedKey = null;
		draft = null;
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'template delete failed');
	}
}

async function doPreview(): Promise<void> {
	if (!selected) return;
	try {
		preview = await api.previewTemplate(selected.key, ticketId);
	} catch (err) {
		fail(err instanceof Error ? err.message : 'preview failed');
	}
}

async function createTemplate(): Promise<void> {
	const key = newKey.trim();
	if (!/^[a-z0-9][a-z0-9_]{0,59}$/.test(key)) {
		fail('template key: lowercase letters, digits, underscores');
		return;
	}
	try {
		await api.createTemplate({ key, name: newName.trim() || key, subject: '', body: '' });
		creating = false;
		newKey = '';
		newName = '';
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'template create failed');
	}
}

// ------------------------------------------------------------------
// rules tab
// ------------------------------------------------------------------

interface RuleDraft {
	name: string;
	enabled: boolean;
	event: RuleEventName;
	status: string;
	fromStatus: string;
	priority: string;
	clientId: string;
	tags: string;
	staffOnly: boolean;
	actionType: RuleAction['type'];
	templateKey: string;
	userId: string;
	actionTags: string;
	actionStatus: string;
	webhookUrl: string;
	webhookSecret: string;
}

function emptyRuleDraft(templateKey: string): RuleDraft {
	return {
		name: '',
		enabled: false,
		event: 'ticket.created',
		status: '',
		fromStatus: '',
		priority: '',
		clientId: '',
		tags: '',
		staffOnly: false,
		actionType: 'send_template',
		templateKey,
		userId: '',
		actionTags: '',
		actionStatus: 'closed',
		webhookUrl: '',
		webhookSecret: ''
	};
}

function ruleToDraft(rule: RuleRow): RuleDraft {
	const action = rule.action;
	return {
		name: rule.name,
		enabled: rule.enabled,
		event: rule.match.event as RuleEventName,
		status: rule.match.status ?? '',
		fromStatus: rule.match.fromStatus ?? '',
		priority: rule.match.priority ?? '',
		clientId: rule.match.clientId ?? '',
		tags: (rule.match.tags ?? []).join(', '),
		staffOnly: rule.match.staffOnly ?? false,
		actionType: action.type,
		templateKey: action.type === 'send_template' ? action.templateKey : '',
		userId: action.type === 'assign' ? action.userId : '',
		actionTags: action.type === 'add_tag' ? action.tags.join(', ') : '',
		actionStatus: action.type === 'set_status' ? action.status : 'closed',
		webhookUrl: action.type === 'webhook' ? action.url : '',
		webhookSecret: action.type === 'webhook' ? (action.secret ?? '') : ''
	};
}

function draftToInput(draft: RuleDraft): {
	name: string;
	enabled: boolean;
	match: RuleRow['match'];
	action: RuleAction;
} {
	const tags = draft.tags
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);
	const match: RuleRow['match'] = { event: draft.event };
	if (draft.status) match.status = draft.status;
	if (draft.event === 'ticket.status_changed' && draft.fromStatus) {
		match.fromStatus = draft.fromStatus;
	}
	if (draft.priority) match.priority = draft.priority;
	if (draft.clientId) match.clientId = draft.clientId;
	if (tags.length) match.tags = tags;
	if (draft.staffOnly) match.staffOnly = true;
	let action: RuleAction;
	switch (draft.actionType) {
		case 'send_template':
			action = { type: 'send_template', templateKey: draft.templateKey };
			break;
		case 'assign':
			action = { type: 'assign', userId: draft.userId };
			break;
		case 'add_tag':
			action = {
				type: 'add_tag',
				tags: draft.actionTags.split(',').map((t) => t.trim()).filter(Boolean)
			};
			break;
		case 'set_status':
			action = { type: 'set_status', status: draft.actionStatus };
			break;
		case 'webhook':
			action = {
				type: 'webhook',
				url: draft.webhookUrl,
				...(draft.webhookSecret ? { secret: draft.webhookSecret } : {})
			};
			break;
	}
	return { name: draft.name, enabled: draft.enabled, match, action };
}

let editingId = $state<string | null>(null);
let ruleDraft = $state<RuleDraft | null>(null);
let testEvent = $state<RuleEventName>('ticket.created');
let testResult = $state<RuleTestMatch[] | null>(null);

const editing = $derived(rules.find((r) => r.id === editingId) ?? null);

function startEdit(rule: RuleRow | null): void {
	editingId = rule?.id ?? null;
	ruleDraft = rule ? ruleToDraft(rule) : emptyRuleDraft(templates[0]?.key ?? '');
}

async function toggleRuleEnabled(rule: RuleRow): Promise<void> {
	try {
		await api.patchRule(rule.id, { enabled: !rule.enabled });
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'rule update failed');
	}
}

async function removeRule(rule: RuleRow): Promise<void> {
	if (!window.confirm(`delete rule “${rule.name}”?`)) return;
	try {
		await api.deleteRule(rule.id);
		if (editingId === rule.id) startEdit(null);
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'rule delete failed');
	}
}

async function saveRule(): Promise<void> {
	if (!ruleDraft) return;
	const input = draftToInput(ruleDraft);
	if (!input.name.trim()) {
		fail('rule name is required');
		return;
	}
	if (input.action.type === 'send_template' && !input.action.templateKey) {
		fail('pick a template to send');
		return;
	}
	if (input.action.type === 'assign' && !input.action.userId) {
		fail('pick an agent to assign');
		return;
	}
	if (input.action.type === 'add_tag' && input.action.tags.length === 0) {
		fail('add at least one tag');
		return;
	}
	if (input.action.type === 'webhook' && !/^https?:\/\//.test(input.action.url)) {
		fail('webhook url must be http(s)');
		return;
	}
	try {
		if (editing) {
			await api.patchRule(editing.id, input);
		} else {
			await api.createRule(input);
		}
		editingId = null;
		ruleDraft = null;
		await refreshAll();
		onChanged();
	} catch (err) {
		fail(err instanceof Error ? err.message : 'rule save failed');
	}
}

async function runTest(): Promise<void> {
	const id = testTicket.trim();
	if (!id) {
		fail('set the ticket id for the test (use the ticket id field in the detail header)');
		return;
	}
	try {
		const res = await api.testRules({ ticketId: id, event: testEvent });
		testResult = res.matches;
	} catch (err) {
		fail(err instanceof Error ? err.message : 'test failed');
	}
}

function setDraft(patch: Partial<RuleDraft>): void {
	if (ruleDraft) ruleDraft = { ...ruleDraft, ...patch };
}
</script>

<div class="mgmt">
	<div class="mgmt-scroll">
		<header class="mgmt-header">
			<div class="mgmt-head">
				AUTOMATION
				<nav class="m-tabs">
					<button
						class="m-tab"
						class:active={tab === 'templates'}
						onclick={() => (tab = 'templates')}
					>
						templates
					</button>
					<button class="m-tab" class:active={tab === 'rules'} onclick={() => (tab = 'rules')}>
						rules
					</button>
				</nav>
			</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		<div class="mgmt-body">
			{#if error}
				<div class="mgmt-error">{error}</div>
			{/if}

			{#if tab === 'templates'}
				<div class="m-grid-16">
					<div class="m-stack">
						<div class="m-row-between">
							<h3 class="settings-h2">templates</h3>
							<button class="m-btn" onclick={() => (creating = !creating)}>new</button>
						</div>
						{#if creating}
							<div class="m-box m-box-tight">
								<input
									bind:value={newKey}
									placeholder="key (e.g. ticket_new)"
									class="m-input fw"
								/>
								<input
									bind:value={newName}
									placeholder="display name"
									class="m-input fw"
								/>
								<button class="m-btn" onclick={() => void createTemplate()}>
									create
								</button>
							</div>
						{/if}
						{#each templates as template (template.key)}
							<button
								class="m-template-item"
								class:active={template.key === selectedKey}
								onclick={() => selectTemplate(template.key)}
							>
								<div class="m-row-between">
									<span class="m-truncate">{template.key}</span>
									<span class="m-shrink-0" class:text-ok={template.enabled}>
										{template.enabled ? 'on' : 'off'}
									</span>
								</div>
								<div class="m-truncate mgmt-note">{template.name}</div>
							</button>
						{/each}
						{#if templates.length === 0}
							<p class="mgmt-note">no templates — create one</p>
						{/if}
					</div>

					<div class="m-stack-3">
						{#if selected && draft}
							<div class="m-row">
								<button class="m-btn" onclick={() => void toggleEnabled()}>
									{selected.enabled ? 'disable' : 'enable'}
								</button>
								<button class="m-btn" onclick={() => void doPreview()}>
									preview{ticketId ? '' : ' (blank)'}
								</button>
								<button class="m-btn-dim" onclick={() => void removeTemplate()}>
									delete
								</button>
							</div>
							<input
								bind:value={draft.name}
								placeholder="display name"
								class="m-input fw"
							/>
							<input
								bind:value={draft.subject}
								placeholder={"subject — {{ticket.number}}, {{client.name}}, …"}
								class="m-input fw"
							/>
							<textarea
								bind:value={draft.body}
								placeholder={"body — {{body}}, {{agent.name}}, …"}
								rows={12}
								class="m-input fw m-mono-s"
							></textarea>
							<button class="m-btn" onclick={() => void saveTemplate()}>save</button>
							{#if preview}
								<div class="m-stack m-box-mono">
									<div class="settings-h2">
										rendered{ticketId ? ' against the selected ticket' : ' with no ticket'}
									</div>
									<div class="mgmt-body-text">
										<span class="mgmt-note">subject: </span>
										{preview.subject}
									</div>
									<pre class="m-preview-pre">{preview.body}</pre>
								</div>
							{/if}
						{:else}
							<p class="mgmt-note">select a template to edit</p>
						{/if}
					</div>
				</div>
			{:else}
				<div class="m-stack-3">
					<div class="m-row-between">
						<h3 class="settings-h2">rules — disabled until enabled</h3>
						<button class="m-btn" onclick={() => startEdit(null)}>new rule</button>
					</div>

					<div class="m-stack">
						{#each rules as rule (rule.id)}
							<div class="m-rule-row" class:active={rule.id === editingId}>
								<div class="m-row-between">
									<div class="m-min-w-0">
										<span class={rule.enabled ? 'text-fg' : 'text-dim'}>
											{rule.name}
										</span>
										<span class="mgmt-note">— {describeMatch(rule.match)}</span>
									</div>
									<div class="m-row m-shrink-0">
										<button
											class="m-btn-tiny"
											onclick={() => startEdit(rule)}
										>
											edit
										</button>
										<button
											class="m-btn-tiny"
											class:on={rule.enabled}
											onclick={() => void toggleRuleEnabled(rule)}
										>
											{rule.enabled ? 'on' : 'off'}
										</button>
										<button
											class="m-btn-tiny"
											class:danger={true}
											onclick={() => void removeRule(rule)}
										>
											del
										</button>
									</div>
								</div>
								<div class="mgmt-note m-mt4">
									→ {describeAction(rule.action)}
								</div>
							</div>
						{/each}
						{#if rules.length === 0}
							<p class="mgmt-note">no rules yet — nothing will ever fire</p>
						{/if}
					</div>

					{#if ruleDraft}
						<div class="m-rule-draft">
							<div class="m-grid2">
								<input
									bind:value={ruleDraft.name}
									placeholder="rule name"
									class="m-input"
								/>
								<div class="m-row">
									<select
										bind:value={ruleDraft.event}
										class="m-input"
									>
										{#each RULE_EVENTS as event (event)}
											<option value={event}>{event}</option>
										{/each}
									</select>
									<label class="m-check">
										<input
											type="checkbox"
											checked={ruleDraft.enabled}
											onchange={(event) =>
												setDraft({
													enabled: (event.currentTarget as HTMLInputElement)
														.checked
												})}
										/>
										enabled
									</label>
								</div>
								<select bind:value={ruleDraft.status} class="m-input">
									<option value="">status: any</option>
									{#each TICKET_STATUSES as s (s)}
										<option value={s}>status: {s}</option>
									{/each}
								</select>
								{#if ruleDraft.event === 'ticket.status_changed'}
									<select bind:value={ruleDraft.fromStatus} class="m-input">
										<option value="">from status: any</option>
										{#each TICKET_STATUSES as s (s)}
											<option value={s}>from: {s}</option>
										{/each}
									</select>
								{/if}
								<select bind:value={ruleDraft.priority} class="m-input">
									<option value="">priority: any</option>
									{#each TICKET_PRIORITIES as p (p)}
										<option value={p}>priority: {p}</option>
									{/each}
								</select>
								<select bind:value={ruleDraft.clientId} class="m-input">
									<option value="">client: any</option>
									{#each clients as client (client.id)}
										<option value={client.id}>client: {client.name}</option>
									{/each}
								</select>
								<input
									bind:value={ruleDraft.tags}
									placeholder="tags (comma-separated, all must match)"
									class="m-input"
								/>
								<label class="m-check">
									<input
										type="checkbox"
										checked={ruleDraft.staffOnly}
										onchange={(event) =>
											setDraft({
												staffOnly: (event.currentTarget as HTMLInputElement)
													.checked
											})}
									/>
									staff-only (event actor must be staff)
								</label>
							</div>

							<div class="m-stack m-divider">
								<div class="m-row">
									<span class="settings-h2">action</span>
									<select bind:value={ruleDraft.actionType} class="m-input">
										{#each Object.keys(ACTION_LABELS) as type (type)}
											<option value={type}>{ACTION_LABELS[type as RuleAction['type']]}</option>
										{/each}
									</select>
								</div>
								<div class="m-grid2">
									{#if ruleDraft.actionType === 'send_template'}
										<select bind:value={ruleDraft.templateKey} class="m-input">
											<option value="">template…</option>
											{#each templates as template (template.key)}
												<option value={template.key}>
													{template.key}
													{template.enabled ? '' : ' (disabled)'}
												</option>
											{/each}
										</select>
									{/if}
									{#if ruleDraft.actionType === 'assign'}
										<select bind:value={ruleDraft.userId} class="m-input">
											<option value="">agent…</option>
											{#each staff as member (member.id)}
												<option value={member.id}>
													{member.name} ({member.role})
												</option>
											{/each}
										</select>
									{/if}
									{#if ruleDraft.actionType === 'add_tag'}
										<input
											bind:value={ruleDraft.actionTags}
											placeholder="tags to add (comma-separated)"
											class="m-input"
										/>
									{/if}
									{#if ruleDraft.actionType === 'set_status'}
										<select bind:value={ruleDraft.actionStatus} class="m-input">
											{#each TICKET_STATUSES as s (s)}
												<option value={s}>{s}</option>
											{/each}
										</select>
									{/if}
									{#if ruleDraft.actionType === 'webhook'}
										<input
											bind:value={ruleDraft.webhookUrl}
											placeholder="https://example.com/hook"
											class="m-input"
										/>
										<input
											bind:value={ruleDraft.webhookSecret}
											placeholder="HMAC secret (optional, min 8 chars)"
											class="m-input"
										/>
									{/if}
								</div>
							</div>

							<div class="m-row">
								<button class="m-btn" onclick={() => void saveRule()}>
									{editing ? 'save rule' : 'create rule'}
								</button>
								<button class="m-btn-dim" onclick={() => startEdit(null)}>
									cancel
								</button>
							</div>
						</div>
					{/if}

					<div class="m-divider">
						<div class="settings-h2">test — what would fire</div>
						<div class="m-row-wrap">
							<select bind:value={testEvent} class="m-input">
								{#each RULE_EVENTS as event (event)}
									<option value={event}>{event}</option>
								{/each}
							</select>
							<input
								bind:value={testTicket}
								placeholder="ticket id (or use the one selected in the queue)"
								class="m-input w72"
							/>
							<button
								class="m-btn"
								onclick={() => {
									if (ticketId) testTicket = ticketId;
								}}
							>
								use selected
							</button>
							<button class="m-btn" onclick={() => void runTest()}>
								run test (dry run)
							</button>
						</div>
						{#if testResult}
							<div class="m-box m-stack">
								{#if testResult.length === 0}
									<p class="mgmt-note">no rules would fire for this ticket + event</p>
								{/if}
								{#each testResult as match (match.ruleId)}
									<div class="m-row-between">
										<span>
											{match.name} — {describeMatch(match.match)} →
											{describeAction(match.action)}
										</span>
										<span class={match.enabled ? 'text-ok' : 'text-warn'}>
											{match.enabled ? 'would fire' : 'would fire if enabled'}
										</span>
									</div>
								{/each}
							</div>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	</div>
</div>
