// Composer state for chunked (tus) file staging — the legacy
// useStagedUploads hook re-shaped as a $state module. Pick → stage in the
// background with per-file progress → send references the ready ids. The
// File reference is the entry's identity (pick events mint fresh objects).
import { stageUpload, cancelStagedUpload } from './uploads-client';

export type ComposerUpload = {
	file: File;
	id?: string;
	offset: number;
	status: 'staging' | 'ready' | 'error';
	error?: string;
};

export const MAX_COMPOSER_UPLOADS = 10;

export const stagedUploads = {
	state: $state<ComposerUpload[]>([]),

	patchEntry(file: File, patch: Partial<ComposerUpload>) {
		this.state = this.state.map((s) => (s.file === file ? { ...s, ...patch } : s));
	},

	addFiles(files: File[]) {
		const room = Math.max(0, MAX_COMPOSER_UPLOADS - this.state.length);
		const fitting = files.slice(0, room).map((file) => ({
			file,
			offset: 0,
			status: 'staging' as const
		}));
		if (fitting.length === 0) return;
		this.state = [...this.state, ...fitting];
		for (const entry of fitting) {
			void stageUpload(entry.file, (offset) => this.patchEntry(entry.file, { offset }))
				.then((id) =>
					this.patchEntry(entry.file, { id, status: 'ready', offset: entry.file.size })
				)
				.catch((err) =>
					this.patchEntry(entry.file, {
						status: 'error',
						error: err instanceof Error ? err.message : 'upload failed'
					})
				);
		}
	},

	removeFile(file: File) {
		const entry = this.state.find((s) => s.file === file);
		if (entry?.id) void cancelStagedUpload(entry.id);
		this.state = this.state.filter((s) => s.file !== file);
	},

	clear() {
		for (const entry of this.state) {
			if (entry.id && entry.status !== 'error') void cancelStagedUpload(entry.id);
		}
		this.state = [];
	},

	readyIds(): string[] {
		return this.state.filter((s) => s.status === 'ready' && s.id).map((s) => s.id as string);
	},

	inFlight(): boolean {
		return this.state.some((s) => s.status === 'staging');
	}
};
