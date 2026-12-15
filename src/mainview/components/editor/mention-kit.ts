import { MentionInputPlugin, MentionPlugin } from '@platejs/mention/react';
import { KEYS } from 'platejs';
import type { PlateEditor } from 'platejs/react';
import { MentionElement, MentionInputElement } from '../editor/mention-node';

export const MentionKit = [
    MentionPlugin.configure({
        options: {
            triggerPreviousCharPattern: /^$|^[\s"']$/,
            triggerQuery: (editor: PlateEditor) =>
                !editor.api.some({
                    match: {
                        type: [
                            editor.getType(KEYS.codeBlock),
                            editor.getType(KEYS.slashInput),
                        ],
                    },
                }),
        },
        parsers: {
            html: {
                deserializer: {
                    isElement: true,
                    rules: [
                        {
                            validClassName: 'mention',
                            validNodeName: 'SPAN',
                        },
                    ],
                    parse: ({ element }) => {
                        const htmlEl = element as HTMLElement;
                        const key =
                            htmlEl.getAttribute('data-mention-key') ??
                            undefined;
                        const rawValue =
                            htmlEl.getAttribute('data-mention-value') ??
                            htmlEl.textContent?.replace(/^@/, '').trim() ??
                            '';

                        if (!rawValue && !key) return undefined;

                        return {
                            type: KEYS.mention,
                            key,
                            value: rawValue,
                            children: [{ text: '' }],
                        };
                    },
                },
            },
        },
    }).withComponent(MentionElement),

    MentionInputPlugin.withComponent(MentionInputElement),
];
