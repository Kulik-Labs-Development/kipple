// Composer state for chunked (tus) file staging — the legacy
// useStagedUploads hook re-shaped as a writable store + actions module.
// Pick → stage in the background with per-file progress → send references
// the ready ids. The File reference is the entry's identity (pick events
// mint fresh objects). This is a .ts module: Svelte runes are compile-time
// transforms for .svelte files only, so the state is a svelte/store
// writable (components subscribe to $stagedUploadsList).
import { get, writable } from 'svelte/store';

import { stageUpload, cancelStagedUpload } from './uploads-client';

export type ComposerUpload = {
	file: File;
	id?: string;
	offset: number;
	status: 'staging' | 'ready' | 'error';
	error?: string;
};

export const MAX_COMPOSER_UPLOADS = 10;

const list = writable<ComposerUpload[]>([]);

/** The staged-upload list — components read `$stagedUploadsList`. */
export const stagedUploadsList = list;

function patchEntry(file: File, patch: Partial<ComposerUpload>) {
	list.update((state) => state.map((s) => (s.file === file ? { ...s, ...patch } : s)));
}

function addFiles(files: File[]) {
	const room = Math.max(0, MAX_COMPOSER_UPLOADS - get(list).length);
	const fitting = files.slice(0, room).map((file) => ({
		file,
		offset: 0,
		status: 'staging' as const
	}));
	if (fitting.length === 0) return;
	list.update((state) => [...state, ...fitting]);
	for (const entry of fitting) {
		void stageUpload(entry.file, (offset) => patchEntry(entry.file, { offset }))
			.then((id) =>
				patchEntry(entry.file, { id, status: 'ready', offset: entry.file.size })
			)
			.catch((err) =>
				patchEntry(entry.file, {
					status: 'error',
					error: err instanceof Error ? err.message : 'upload failed'
				})
			);
	}
}

function removeFile(file: File) {
	const entry = get(list).find((s) => s.file === file);
	if (entry?.id) void cancelStagedUpload(entry.id);
	list.update((state) => state.filter((s) => s.file !== file));
}

function clear() {
	for (const entry of get(list)) {
		if (entry.id && entry.status !== 'error') void cancelStagedUpload(entry.id);
	}
	list.set([]);
}

function readyIds(): string[] {
	return get(list).filter((s) => s.status === 'ready' && s.id).map((s) => s.id as string);
}

function inFlight(): boolean {
	return get(list).some((s) => s.status === 'staging');
}

export const stagedUploads = {
	addFiles,
	removeFile,
	clear,
	readyIds,
	inFlight
};
