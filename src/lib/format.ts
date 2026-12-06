// Small display helpers for the UI (the old web's format library is an M3
// parity item; this covers what M2 renders).

export function timeAgo(iso: string, now: Date = new Date()): string {
	const then = new Date(iso).getTime();
	if (Number.isNaN(then)) return '';
	const sec = Math.max(0, Math.floor((now.getTime() - then) / 1000));
	if (sec < 60) return `${sec}s`;
	const min = Math.floor(sec / 60);
	if (min < 60) return `${min}m`;
	const hr = Math.floor(min / 60);
	if (hr < 24) return `${hr}h`;
	const day = Math.floor(hr / 24);
	return `${day}d`;
}

export function formatDateTime(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString();
}

export function formatStamp(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Legacy formatClock: the topbar timer chip (H:mm:ss past the hour, mm:ss
// under it).
export function formatClock(totalSeconds: number): string {
	const s = Math.max(0, Math.floor(totalSeconds));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = s % 60;
	const mm = String(m).padStart(2, '0');
	const ss = String(sec).padStart(2, '0');
	return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Legacy formatDuration: TimePanel totals + entry rows.
export function formatDuration(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(seconds / 3600);
	const mins = Math.floor((seconds % 3600) / 60);
	if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
	if (mins > 0) return `${mins}m`;
	return `${seconds}s`;
}
// Legacy formatFileSize: attachment chip sizes ("512 B", "1.5 KB", "3 MB").
function fmt(n: number): string {
	return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function formatFileSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 ** 2) return `${fmt(Math.round((bytes / 1024) * 10) / 10)} KB`;
	if (bytes < 1024 ** 3) return `${fmt(Math.round((bytes / (1024 ** 2)) * 10) / 10)} MB`;
	return `${fmt(Math.round((bytes / (1024 ** 3)) * 10) / 10)} GB`;
}
