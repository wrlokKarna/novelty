import {
    BasicBlocksPlugin,
    BasicMarksPlugin,
} from '@platejs/basic-nodes/react';
import {
    FontBackgroundColorPlugin,
    FontColorPlugin,
    TextAlignPlugin,
} from '@platejs/basic-styles/react';
import { CodeBlockPlugin } from '@platejs/code-block/react';
import { ListPlugin } from '@platejs/list-classic/react';
import { SlashInputPlugin, SlashPlugin } from '@platejs/slash-command/react';
import { KEYS } from 'platejs';
import { ParagraphPlugin, type PlateEditor } from 'platejs/react';
import { MentionKit } from '@/mainview/components/editor/mention-kit';
import { SlashInputElement } from './SlashNode';

/**
 * Plugin kit backing `RichTextEditor`. The node set is deliberately limited to
 * the blocks/marks the serializer in `./htmlSerializer` understands.
 */
export const editorPlugins = [
    BasicBlocksPlugin,
    // Render paragraphs as `<p>` elements so DOM output and styles stay aligned.
    ParagraphPlugin.configure({ render: { as: 'p' } }),
    BasicMarksPlugin,
    ListPlugin,
    CodeBlockPlugin,
    TextAlignPlugin.configure({
        inject: {
            nodeProps: {
                nodeKey: 'textAlign',
                styleKey: 'textAlign',
            },
            targetPlugins: [
                KEYS.p,
                KEYS.h1,
                KEYS.h2,
                KEYS.h3,
                KEYS.h4,
                KEYS.h5,
                KEYS.h6,
                KEYS.blockquote,
            ],
        },
    }),
    FontColorPlugin,
    FontBackgroundColorPlugin,
    ...MentionKit,
    SlashPlugin.configure({
        options: {
            triggerQuery: (editor: PlateEditor) =>
                !editor.api.some({
                    match: { type: editor.getType(KEYS.codeBlock) },
                }),
        },
    }),
    SlashInputPlugin.withComponent(SlashInputElement),
];
