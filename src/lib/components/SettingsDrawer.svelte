<script lang="ts">
// System settings drawer (Swiss layout, superuser only). An in-flow column
// that slides out from the left edge — the page area (the queue) stays
// beside it. Items open system settings sections in that page area;
// unbuilt rows render as honest stubs with a tag. (Legacy SettingsDrawer.)
export type DrawerPanel =
	| 'general'
	| 'appearance'
	| 'mail'
	| 'uploads'
	| 'users'
	| 'invites'
	| 'clients'
	| 'selfReg'
	| 'sla'
	| 'automation'
	| 'holds'
	| 'api'
	| 'webhooks';

interface DrawerItem {
	id: DrawerPanel | 'notifications' | 'audit';
	label: string;
	// stub rows: an honest "not built yet" tag (legacy drawer.stub)
	stub?: string;
}

const GROUPS: { id: string; items: DrawerItem[] }[] = [
	{
		id: 'instance',
		items: [
			{ id: 'general', label: 'general' },
			{ id: 'appearance', label: 'appearance' },
			{ id: 'mail', label: 'mail' },
			{ id: 'uploads', label: 'uploads' },
			{ id: 'notifications', label: 'notifications', stub: 'not built yet' }
		]
	},
	{
		id: 'people',
		items: [
			{ id: 'users', label: 'users & roles' },
			{ id: 'invites', label: 'agent invites' }
		]
	},
	{
		id: 'clients',
		items: [
			{ id: 'clients', label: 'clients & branding' },
			{ id: 'selfReg', label: 'self-registration' }
		]
	},
	{
		id: 'ticketing',
		items: [
			{ id: 'sla', label: 'sla' },
			{ id: 'automation', label: 'automation' },
			{ id: 'holds', label: 'holds' },
			{ id: 'audit', label: 'audit log', stub: 'not built yet' }
		]
	},
	{
		id: 'integrations',
		items: [
			{ id: 'api', label: 'api & mcp' },
			{ id: 'webhooks', label: 'webhooks' }
		]
	}
];

let {
	current,
	onOpen,
	onClose
}: {
	/** The system settings section open in the page area (highlighted row). */
	current: DrawerPanel | null;
	onOpen: (panel: DrawerPanel) => void;
	onClose: () => void;
} = $props();

// Type-level backstop for the click path: stub rows are disabled, but the
// id union still carries the stub ids, so narrow before onOpen.
function openItem(id: DrawerItem['id']): void {
	if (id === 'notifications' || id === 'audit') return;
	onOpen(id);
}
</script>

<aside class="settings-drawer">
	<div class="drawer-head">
		<span class="drawer-title">system settings</span>
		<button class="drawer-close" onclick={onClose}>close ×</button>
	</div>

	<div class="drawer-scroll">
		{#each GROUPS as group (group.id)}
			<div>
				<div class="drawer-group">{group.id}</div>
				{#each group.items as item (item.id)}
					<button
						class="drawer-row"
						class:active={current === item.id}
						class:stub={item.stub !== undefined}
						disabled={item.stub !== undefined}
						onclick={() => openItem(item.id)}
					>
						<span class="drawer-row-label">{item.label}</span>
						{#if item.stub}
							<span class="drawer-row-tag">{item.stub}</span>
						{/if}
					</button>
				{/each}
			</div>
		{/each}
	</div>
</aside>
