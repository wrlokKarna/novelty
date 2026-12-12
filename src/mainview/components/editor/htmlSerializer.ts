import {
    createSlateEditor,
    type TSlateEditor,
    type Value,
} from 'platejs';
import { serializeHtml } from 'platejs/static';
import { editorPlugins } from './plugins';

const HTML_ESCAPES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
};

const HTML_TAG =
    /<\/?(?:p|h[1-6]|ul|ol|li|blockquote|pre|code|div|span|strong|b|em|i|u|s|br|a|img|table|hr)\b/i;

function escapeHtml(text: string): string {
    return text.replace(/[&<>]/g, (char) => HTML_ESCAPES[char] ?? char);
}

/**
 * Headless Plate editor instance for serializing and deserializing
 * outside a React component tree.
 */
const staticEditor: TSlateEditor = createSlateEditor({
    plugins: editorPlugins,
});

/**
 * Normalizes raw text or HTML so Plate's HTML deserializer never drops plain text.
 */
export function normalizeHtml(content: string | null | undefined): string {
    if (!content || content.trim().length === 0) return '';

    if (HTML_TAG.test(content)) return content;

    return `<p>${escapeHtml(content).replace(/\n/g, '<br>')}</p>`;
}

/**
 * Serializes a Plate Value into an HTML string using Plate's static serializer.
 */
export async function htmlSerialize(
    value: Value | null | undefined,
    editor: TSlateEditor = staticEditor
): Promise<string> {
    if (!value || value.length === 0) return '';

    editor.children = value;
    return serializeHtml(editor);
}

export const plateValueToHtml = htmlSerialize;

/**
 * Deserializes an HTML string (or plain text) into a Plate Value.
 */
export function htmlDeserialize(
    content: string | null | undefined,
    editor = staticEditor
): Value {
    const normalized = normalizeHtml(content);
    if (!normalized) return editor.api.create.value() as Value;

    const nodes = editor.api.html.deserialize({ element: normalized });
    return (nodes.length > 0 ? nodes : editor.api.create.value()) as Value;
}