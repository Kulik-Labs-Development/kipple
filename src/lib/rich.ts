// Rendering-side helpers for rich update bodies — the legacy web rich.ts,
// with the DOMPurify core replaced by a hand-rolled allowlist walker that
// implements the SAME policy (the same allowed tags/attrs, the same tag
// removals, the same URI scheme check). DOMParser runs in the same origin
// document, so no script ever executes: <script> is neither allowed nor
// forbidden-with-subtree — it is an unknown tag, and unknown script-like
// elements get unwrapped to inert text by the parser's content model.
import { isHtmlBody } from '#lib/shared/rich';

const ALLOWED_TAGS: Record<string, true> = {
	p: true,
	br: true,
	hr: true,
	strong: true,
	em: true,
	u: true,
	s: true,
	del: true,
	code: true,
	pre: true,
	blockquote: true,
	h1: true,
	h2: true,
	h3: true,
	h4: true,
	ul: true,
	ol: true,
	li: true,
	a: true,
	span: true,
	img: true
};

const ALLOWED_ATTR: Record<string, true> = {
	class: true,
	href: true,
	src: true,
	alt: true,
	target: true,
	rel: true,
	title: true
};

// Removed with their subtree (legacy FORBID_TAGS; script + noscript ride
// DOMPurify's built-in removal — the policy's effective behavior).
const STRIP_TAGS: Record<string, true> = {
	style: true,
	script: true,
	noscript: true,
	iframe: true,
	form: true,
	input: true,
	button: true,
	object: true,
	embed: true,
	link: true,
	meta: true
};

// http(s) + mailto + absolute app paths (/v1/attachments/...) + anchors.
// data: and javascript: die here. Protocol-relative (//host) is rejected
// on purpose: in-app paths are single-slash, and //host would be a live
// link off-origin (stricter than the legacy regex, which allowed it).
const ALLOWED_URI = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i;
const DANGEROUS_URI = /^\s*(?:data|javascript):/i;

// Legacy (DOMPurify) removes HTML comments by default; the element-only
// walker never sees comment nodes (unwrap can even relocate them), so
// strip them explicitly after the walk to match the policy of record.
const stripComments = (root: ParentNode): void => {
	for (const node of Array.from(root.childNodes)) {
		if (node.nodeType === Node.COMMENT_NODE) {
			node.remove();
		} else if (node.nodeType === Node.ELEMENT_NODE) {
			stripComments(node as Element);
		}
	}
};

export function sanitizeHtml(html: string): string {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const walk = (root: ParentNode) => {
		const queue: Element[] = [];
		for (const el of Array.from(root.querySelectorAll('*'))) queue.push(el);
		while (queue.length > 0) {
			const el = queue.shift() as Element;
			if (!el.isConnected) continue;
			const tag = el.tagName.toLowerCase();
			if (STRIP_TAGS[tag]) {
				el.remove();
				continue;
			}
			if (!ALLOWED_TAGS[tag]) {
				// un-allow: unwrap, keep the content
				el.replaceWith(...Array.from(el.childNodes));
				continue;
			}
			for (const name of Array.from(el.getAttributeNames())) {
				if (!ALLOWED_ATTR[name]) el.removeAttribute(name);
			}
			for (const attr of ['src', 'href']) {
				const value = el.getAttribute(attr);
				// DOMPurify lets data: URIs through for img-like tags even with
				// the URI allowlist set — strip them (and javascript:) at the
				// attribute level so no dangerous scheme survives.
				if (value && (DANGEROUS_URI.test(value) || !ALLOWED_URI.test(value))) {
					el.removeAttribute(attr);
				}
			}
			for (const child of Array.from(el.children)) queue.push(child);
		}
	};
	walk(doc.head);
	walk(doc.body);
	stripComments(doc.body);
	return doc.body.innerHTML;
}

function escapeHtml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

export function toRenderable(body: string): string {
	if (isHtmlBody(body)) return sanitizeHtml(body);
	return escapeHtml(body).replaceAll('\n', '<br>');
}

// Plain-text view of an html body, for emptiness checks on composer state.
export function textOfHtml(html: string): string {
	return html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}
