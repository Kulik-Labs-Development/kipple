import type { ColorMode } from '@kipple/shared';

// Port of the old web theme application (same localStorage key, same
// data-theme/data-mode attributes the @kipple/ui theme CSS targets).

const STORAGE_KEY = 'kipple.theme';

export interface ThemeChoice {
	theme: string;
	colorMode: ColorMode;
}

export function resolveMode(colorMode: ColorMode): 'light' | 'dark' {
	if (colorMode !== 'system') return colorMode;
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(choice: ThemeChoice): void {
	document.documentElement.dataset.theme = choice.theme;
	document.documentElement.dataset.mode = resolveMode(choice.colorMode);
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
	} catch {
		/* storage unavailable — theme still applies for the session */
	}
}

export function readStoredTheme(): ThemeChoice | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const saved = JSON.parse(raw) as Partial<ThemeChoice>;
		if (typeof saved.theme !== 'string') return null;
		return { theme: saved.theme, colorMode: (saved.colorMode as ColorMode) ?? 'system' };
	} catch {
		return null;
	}
}

export function watchSystemScheme(onChange: (dark: boolean) => void): () => void {
	const media = window.matchMedia('(prefers-color-scheme: dark)');
	const listener = (event: MediaQueryListEvent) => onChange(event.matches);
	media.addEventListener('change', listener);
	return () => media.removeEventListener('change', listener);
}
