import { toggleCodeBlock as toggleCodeBlockTransform } from '@platejs/code-block';
import { toggleList } from '@platejs/list-classic';
import { KEYS } from 'platejs';
import { type PlateEditor } from 'platejs/react';

function ensureBlockSelection(editor: PlateEditor): boolean {
    if (editor.selection) return true;

    const entry = editor.api.block() ?? editor.api.node([0]);
    if (!entry) return false;

    const endPoint = editor.api.end(entry[1]);
    if (endPoint) {
        editor.tf.select(endPoint);
    } else {
        editor.tf.select(entry[1]);
    }

    return Boolean(editor.selection);
}

export function applyBlockCommand(editor: PlateEditor, type: string) {
    if (!ensureBlockSelection(editor)) return;

    switch (type) {
        case KEYS.ulClassic:
            return toggleBulletedList(editor);
        case KEYS.olClassic:
            return toggleNumberedList(editor);
        case KEYS.blockquote:
            return toggleBlockquote(editor);
        case KEYS.codeBlock:
            return toggleCodeBlock(editor);
        default:
            return editor.tf.toggleBlock(type);
    }
}

export const isBlockActive = (editor: PlateEditor, type: string): boolean => {
    if (!editor.selection) return false;

    try {
        return editor.api.some({
            at: editor.selection,
            match: { type },
        });
    } catch {
        return false;
    }
};

export const setHeadingType = (editor: PlateEditor, type: string): void => {
    if (!editor.selection) return;

    const entry = editor.api.block({ at: editor.selection });
    if (!entry) return;

    const [, path] = entry;
    const currentType = entry[0].type;

    // Toggle back to normal paragraph if clicking the already-active heading
    const nextType = type !== KEYS.p && currentType === type ? KEYS.p : type;

    editor.tf.setNodes({ type: nextType }, { at: path });
};

export const toggleBlockquote = (editor: PlateEditor): void => {
    if (!ensureBlockSelection(editor)) return;
    editor.tf.toggleBlock(KEYS.blockquote);
};

export const toggleCodeBlock = (editor: PlateEditor): void => {
    toggleCodeBlockTransform(editor);
};

export const isListActive = (
    editor: PlateEditor,
    listType: string
): boolean => {
    if (!editor.selection) return false;

    try {
        return editor.api.some({
            at: editor.selection,
            match: { type: listType },
        });
    } catch {
        return false;
    }
};

const toggleListOnCurrentBlock = (
    editor: PlateEditor,
    listType: typeof KEYS.ulClassic | typeof KEYS.olClassic
): void => {
    if (!editor.selection) return;

    const blockEntry = editor.api.block({ at: editor.selection });
    if (!blockEntry) return;

    toggleList(editor, { type: listType });
};

export const toggleBulletedList = (editor: PlateEditor): void => {
    toggleListOnCurrentBlock(editor, KEYS.ulClassic);
};

export const toggleNumberedList = (editor: PlateEditor): void => {
    toggleListOnCurrentBlock(editor, KEYS.olClassic);
};
