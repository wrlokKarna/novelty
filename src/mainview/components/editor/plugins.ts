import {
    BasicBlocksPlugin,
    BasicMarksPlugin,
} from '@platejs/basic-nodes/react';
import { CodeBlockPlugin } from '@platejs/code-block/react';
import { ListPlugin } from '@platejs/list-classic/react';
import { SlashInputPlugin, SlashPlugin } from '@platejs/slash-command/react';
import { KEYS, type SlateEditor } from 'platejs';
import { ParagraphPlugin } from 'platejs/react';
import { TextAlignPlugin } from '@platejs/basic-styles/react';
import { SlashInputElement } from './SlashNode';
import { MentionKit } from '@/mainview/components/editor/mention-kit';
import { FontBackgroundColorPlugin, FontColorPlugin } from '@platejs/basic-styles/react';

/**
 * Plugin kit backing `RichTextEditor`. The node set is deliberately limited to
 * the blocks/marks the serializer in `./htmlSerializer` understands.
 */
export const editorPlugins = [
    // Paragraphs default to `div`; render them as real `<p>` tags so the DOM
    // and the editor styles agree.
    ParagraphPlugin.configure({ render: { as: 'p' } }),
    BasicBlocksPlugin,
    BasicMarksPlugin,
    ListPlugin,
    CodeBlockPlugin,
    TextAlignPlugin.configure({
        inject: {
            nodeProps: {
                nodeKey: 'textAlign',
                styleKey: 'textAlign',
            },
            targetPlugins: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'],
        },
    }),
    SlashPlugin.configure({
        options: {
            triggerQuery: (editor: SlateEditor) =>
                !editor.api.some({
                    match: { type: editor.getType(KEYS.codeBlock) },
                }),
        },
    }),
    SlashInputPlugin.withComponent(SlashInputElement),
    ...MentionKit,
    FontColorPlugin,
    FontBackgroundColorPlugin,
];
