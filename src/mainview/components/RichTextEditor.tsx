import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    type ForwardedRef,
} from 'react';
import { RangeApi, type Value } from 'platejs';
import {
    Plate,
    PlateContent,
    usePlateEditor,
    type PlateEditor,
} from 'platejs/react';
import { FormattingToolbar } from '../ui/FormattingToolbar';
import { BubbleToolbar } from './editor/BubbleToolbar';
import { htmlDeserialize, plateValueToHtml } from './editor/htmlSerializer';
import { editorPlugins } from './editor/plugins';

interface RichTextEditorProps {
    tabId: string;
    initialContent?: string | null;
    onChange: (content: string) => void;
    showToolbar?: boolean;
    showBubbleMenu?: boolean;
    onCursorPosition?: (line: number, col: number) => void;
    editable?: boolean;
    onToggleEditable?: () => void;
    isPreviewOpen?: boolean;
    onTogglePreview?: () => void;
    showPreview?: boolean;
    toolbarPortalTarget?: HTMLElement | null;
    debounceMs?: number;
}

export interface RichTextEditorHandle {
    insertContent: (html: string) => void;
    replaceSelection: (html: string) => void;
    getSelectedText: () => string;
    flush: () => Promise<string>;
}

function reportCursorPosition(
    editor: PlateEditor,
    notify: (line: number, col: number) => void
) {
    const { selection } = editor;
    if (!selection) return;

    const start = editor.api.start([]);
    if (!start) return;

    const text = editor.api.string({
        anchor: start,
        focus: selection.focus,
    });
    const lines = text.split('\n');

    notify(lines.length, lines[lines.length - 1].length + 1);
}

interface EditorBodyProps extends RichTextEditorProps {
    forwardedRef: ForwardedRef<RichTextEditorHandle>;
}

function EditorBody({
    initialContent,
    onChange,
    showToolbar,
    showBubbleMenu,
    onCursorPosition,
    editable,
    onToggleEditable,
    isPreviewOpen,
    onTogglePreview,
    showPreview,
    toolbarPortalTarget,
    debounceMs = 200,
    forwardedRef,
}: EditorBodyProps) {
    const editor = usePlateEditor({
        plugins: editorPlugins,
        value: (ed) => htmlDeserialize(initialContent, ed),
    });

    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const onCursorPositionRef = useRef(onCursorPosition);
    onCursorPositionRef.current = onCursorPosition;

    const lastSyncedHtml = useRef<string>(initialContent ?? '');
    const serializeSeqRef = useRef(0);
    const isMountedRef = useRef(true);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearPendingDebounce = useCallback(() => {
        if (debounceTimerRef.current !== null) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
    }, []);

    const serializeAndEmit = useCallback(
        async (value: Value, seq: number): Promise<string> => {
            const html = await plateValueToHtml(value);

            if (!isMountedRef.current || seq !== serializeSeqRef.current) {
                return lastSyncedHtml.current;
            }

            if (html !== lastSyncedHtml.current) {
                lastSyncedHtml.current = html;
                onChangeRef.current(html);
            }

            return html;
        },
        []
    );

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            serializeSeqRef.current += 1;
            clearPendingDebounce();
        };
    }, [clearPendingDebounce]);

    useEffect(() => {
        const nextHtml = initialContent ?? '';
        if (nextHtml === lastSyncedHtml.current) return;

        clearPendingDebounce();
        serializeSeqRef.current += 1;
        lastSyncedHtml.current = nextHtml;
        editor.tf.setValue(htmlDeserialize(nextHtml, editor));
    }, [clearPendingDebounce, editor, initialContent]);

    const handleChange = useCallback(
        ({ value }: { editor: PlateEditor; value: Value }) => {
            clearPendingDebounce();
            const seq = ++serializeSeqRef.current;

            debounceTimerRef.current = setTimeout(() => {
                debounceTimerRef.current = null;
                void serializeAndEmit(value, seq);
            }, debounceMs);
        },
        [clearPendingDebounce, debounceMs, serializeAndEmit]
    );

    const handleSelectionChange = useCallback(
        ({ editor: currentEditor }: { editor: PlateEditor }) => {
            const notify = onCursorPositionRef.current;
            if (notify) reportCursorPosition(currentEditor, notify);
        },
        []
    );

    useImperativeHandle(
        forwardedRef,
        () => ({
            insertContent(html: string) {
                if (!html.trim()) return;

                const nodes = htmlDeserialize(html, editor);
                if (nodes.length === 0) return;

                editor.tf.insertNodes(nodes, { select: true });
                editor.tf.focus();
            },
            replaceSelection(html: string) {
                const { selection } = editor;
                const expanded =
                    !!selection && !RangeApi.isCollapsed(selection);

                if (!html.trim()) {
                    if (expanded) editor.tf.delete();
                    editor.tf.focus();
                    return;
                }

                const nodes = htmlDeserialize(html, editor);
                if (nodes.length === 0) {
                    if (expanded) editor.tf.delete();
                    editor.tf.focus();
                    return;
                }

                if (!selection) {
                    editor.tf.insertNodes(nodes, { select: true });
                    editor.tf.focus();
                    return;
                }

                if (expanded) {
                    editor.tf.delete();
                }

                editor.tf.insertNodes(nodes, { select: true });
                editor.tf.focus();
            },
            getSelectedText() {
                const { selection } = editor;
                if (!selection) return '';

                const [start, end] = RangeApi.edges(selection);
                return editor.api.string({ anchor: start, focus: end });
            },
            async flush() {
                clearPendingDebounce();
                const seq = ++serializeSeqRef.current;
                const currentValue = editor.children as Value;
                return serializeAndEmit(currentValue, seq);
            },
        }),
        [clearPendingDebounce, editor, serializeAndEmit]
    );

    return (
        <Plate
            editor={editor}
            readOnly={editable === false}
            onChange={handleChange}
            onSelectionChange={handleSelectionChange}
        >
            {showToolbar ? (
                <FormattingToolbar
                    editable={editable}
                    onToggleEditable={onToggleEditable}
                    isPreviewOpen={isPreviewOpen}
                    onTogglePreview={onTogglePreview}
                    showPreview={showPreview}
                    portalTarget={toolbarPortalTarget}
                />
            ) : null}

            <PlateContent
                className="plate-editor-content"
                placeholder="Start writing…"
            />

            {showBubbleMenu ? <BubbleToolbar /> : null}
        </Plate>
    );
}

export const RichTextEditor = forwardRef<
    RichTextEditorHandle,
    RichTextEditorProps
>(function RichTextEditor(props, forwardedRef) {
    return (
        <EditorBody key={props.tabId} {...props} forwardedRef={forwardedRef} />
    );
});

export default RichTextEditor;
