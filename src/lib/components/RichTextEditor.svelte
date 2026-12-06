<script lang="ts">
	import { beforeUnmount, onMount } from 'svelte';
	import { get } from 'svelte/store';
	import type { Readable } from 'svelte/store';
	import { createEditor, EditorContent } from 'svelte-tiptap';
	import type { Editor } from 'svelte-tiptap';
	import StarterKit from '@tiptap/starter-kit';
	import Image from '@tiptap/extension-image';
	import Placeholder from '@tiptap/extension-placeholder';
	import { FontSize, FONT_SIZE_CLASSES } from '$lib/tiptap/fontSize';

	// Rich composer for ticket updates (F-14) — the legacy RichTextEditor
	// ported onto svelte-tiptap: the same TipTap engine, so the emitted
	// HTML is 1:1 with what the legacy editor writes (and what the render
	// side sanitizes — see lib/rich.ts).
	let { placeholder, onHtmlChange }: {
		placeholder: string;
		onHtmlChange: (html: string) => void;
	} = $props();

	let editor = $state<Readable<Editor> | undefined>(undefined);

	onMount(() => {
		editor = createEditor({
			// a detached mount target: EditorContent moves the editor element
			// into its own <div> once it is in the document
			element: document.createElement('div'),
			content: '',
			extensions: [
				// Link + Underline come from StarterKit in TipTap v3 —
				// configure them here instead of importing separately.
				StarterKit.configure({
					heading: { levels: [1, 2, 3] },
					link: {
						openOnClick: false,
						autolink: true,
						HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' }
					}
				}),
				Image,
				FontSize,
				Placeholder.configure({ placeholder })
			],
			editorProps: {
				attributes: { class: 'rich-editor-area' }
			},
			onUpdate: ({ editor: e }) => onHtmlChange(e.getHTML())
		});
	});

	beforeUnmount(() => {
		const current = editor ? get(editor) : undefined;
		if (current && !current.isDestroyed) current.destroy();
	});

	function toggleLink() {
		const e = editor ? get(editor) : undefined;
		if (!e) return;
		const previous = e.getAttributes('link').href as string | undefined;
		const href = window.prompt('Link URL', previous ?? '');
		if (href === null) return;
		if (href.trim() === '') {
			e.chain().focus().extendMarkRange('link').unsetMark('link').run();
			return;
		}
		e.chain().focus().extendMarkRange('link').setLink({ href: href.trim(), target: '_blank' }).run();
	}

	function insertImage() {
		const e = editor ? get(editor) : undefined;
		if (!e) return;
		const src = window.prompt('Image URL');
		if (!src || !src.trim()) return;
		const alt = window.prompt('Image description (alt text)') ?? '';
		e.chain().focus().setImage({ src: src.trim(), alt: alt.trim() }).run();
	}
</script>

<div class="rte">
	<div class="rte-toolbar">
		<button
			type="button"
			title="Bold (Ctrl+B)"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('bold') : false}
			onclick={() => $editor?.chain().focus().toggleMark('bold').run()}
		>b</button>
		<button
			type="button"
			title="Italic (Ctrl+I)"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('italic') : false}
			onclick={() => $editor?.chain().focus().toggleMark('italic').run()}
		>i</button>
		<button
			type="button"
			title="Strikethrough"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('strike') : false}
			onclick={() => $editor?.chain().focus().toggleMark('strike').run()}
		>s</button>
		<button
			type="button"
			title="Underline (Ctrl+U)"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('underline') : false}
			onclick={() => $editor?.chain().focus().toggleMark('underline').run()}
		>u</button>
		<button
			type="button"
			title="Inline code"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('code') : false}
			onclick={() => $editor?.chain().focus().toggleMark('code').run()}
		>&lt;/&gt;</button>
		<span class="rte-sep"></span>
		<button
			type="button"
			title="Heading 1"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('heading', { level: 1 }) : false}
			onclick={() => $editor?.chain().focus().setNode('heading', { level: 1 }).run()}
		>h1</button>
		<button
			type="button"
			title="Heading 2"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('heading', { level: 2 }) : false}
			onclick={() => $editor?.chain().focus().setNode('heading', { level: 2 }).run()}
		>h2</button>
		<button
			type="button"
			title="Heading 3"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('heading', { level: 3 }) : false}
			onclick={() => $editor?.chain().focus().setNode('heading', { level: 3 }).run()}
		>h3</button>
		<button
			type="button"
			title="Paragraph"
			class="rte-btn"
			class:rte-on={$editor ? !$editor.isActive('heading') : false}
			onclick={() => $editor?.chain().focus().setNode('paragraph').run()}
		>¶</button>
		<span class="rte-sep"></span>
		<select
			class="rte-size"
			title="Font size"
			aria-label="Font size"
			value={$editor ? FONT_SIZE_CLASSES.find((c) => $editor.isActive('fontSize', { class: c })) ?? '' : ''}
			onchange={(event) => {
				const e = $editor;
				if (!e) return;
				const value = (event.currentTarget as HTMLSelectElement).value;
				if (value) e.chain().focus().setMark('fontSize', { class: value }).run();
				else e.chain().focus().unsetMark('fontSize').run();
			}}
		>
			<option value="">size</option>
			<option value="fs-sm">small</option>
			<option value="fs-base">normal</option>
			<option value="fs-lg">large</option>
			<option value="fs-xl">x-large</option>
		</select>
		<span class="rte-sep"></span>
		<button
			type="button"
			title="Bullet list"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('bulletList') : false}
			onclick={() => $editor?.chain().focus().toggleBulletList().run()}
		>•</button>
		<button
			type="button"
			title="Numbered list"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('orderedList') : false}
			onclick={() => $editor?.chain().focus().toggleOrderedList().run()}
		>1.</button>
		<button
			type="button"
			title="Quote"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('blockquote') : false}
			onclick={() => $editor?.chain().focus().toggleBlockquote().run()}
		>❝</button>
		<button
			type="button"
			title="Code block"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('codeBlock') : false}
			onclick={() => $editor?.chain().focus().toggleCodeBlock().run()}
		>```</button>
		<span class="rte-sep"></span>
		<button
			type="button"
			title="Link"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('link') : false}
			onclick={toggleLink}
		>
			<svg
				width="12"
				height="12"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
			link
		</button>
		<button
			type="button"
			title="Image (URL)"
			class="rte-btn"
			class:rte-on={$editor ? $editor.isActive('image') : false}
			onclick={insertImage}
		>
			<svg
				width="12"
				height="12"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
			img
		</button>
		<button
			type="button"
			title="Divider"
			class="rte-btn"
			onclick={() => $editor?.chain().focus().setHorizontalRule().run()}
		>―</button>
		<span class="rte-sep"></span>
		<button
			type="button"
			title="Clear formatting"
			class="rte-btn"
			onclick={() => $editor?.chain().focus().clearNodes().unsetAllMarks().run()}
		>clear</button>
		<button
			type="button"
			title="Undo (Ctrl+Z)"
			class="rte-btn"
			onclick={() => $editor?.chain().focus().undo().run()}
		>⟲</button>
		<button
			type="button"
			title="Redo (Ctrl+Shift+Z)"
			class="rte-btn"
			onclick={() => $editor?.chain().focus().redo().run()}
		>⟳</button>
	</div>
	<EditorContent editor={$editor} />
</div>
