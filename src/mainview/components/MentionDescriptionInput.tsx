import React, { useEffect, useRef, useState } from 'react';
import type { Chapter } from '@/shared/types/project';
import styles from './PlotArchitectureView.module.css';

export type MentionCategory =
    'Chapter' | 'Character' | 'Location' | 'Organization' | 'Item' | 'Lore';

export interface MentionEntity {
    id: string;
    name: string;
}
export interface MentionOption {
    id: string;
    name: string;
    category?: string;
    type?: 'category' | 'entity' | 'chapter' | 'create';
    targetCategory?: MentionCategory;
}

type Props = {
    value: string;
    onChange: (next: string) => void;
    placeholder?: string;
    chapters: Chapter[];
    characters: MentionEntity[];
    locations: MentionEntity[];
    organizations: MentionEntity[];
    items: MentionEntity[];
    lore: MentionEntity[];
    pendingEntities: Record<string, MentionCategory>;
    knownCategoryMap: Record<string, MentionCategory>;
    onRegisterPending: (name: string, category: MentionCategory) => void;
    onRegisterKnownCategory: (name: string, category: MentionCategory) => void;
    onCreateMentionEntity: (
        name: string,
        category: MentionCategory
    ) => Promise<void>;
    onOpenMention: (
        name: string,
        category: MentionCategory,
        id?: string
    ) => void;
};

const MIN_DESC_HEIGHT = 76;
const AUTO_EXPANDED_DESC_HEIGHT = MIN_DESC_HEIGHT * 2;
const MAX_DESC_HEIGHT = 240;
const CATEGORIES: MentionCategory[] = [
    'Chapter',
    'Character',
    'Location',
    'Organization',
    'Item',
    'Lore',
];

function parseColonCommand(
    raw: string
): { category: MentionCategory; name: string } | null {
    const idx = raw.indexOf(':');
    if (idx < 0) return null;
    const head = raw.slice(0, idx).trim().toLowerCase();
    const name = raw.slice(idx + 1);
    const map: Record<string, MentionCategory> = {
        chapter: 'Chapter',
        chapters: 'Chapter',
        character: 'Character',
        characters: 'Character',
        char: 'Character',
        location: 'Location',
        locations: 'Location',
        loc: 'Location',
        organization: 'Organization',
        organizations: 'Organization',
        org: 'Organization',
        item: 'Item',
        items: 'Item',
        lore: 'Lore',
    };
    const category = map[head];
    if (!category) return null;
    return { category, name };
}

export function autoScrollCaretInBox(boxEl: HTMLDivElement | null) {
    if (!boxEl) return;
    requestAnimationFrame(() => {
        const textarea = boxEl.querySelector('textarea');
        if (textarea) {
            const pos = textarea.selectionStart ?? textarea.value.length;
            const textBeforeCaret = textarea.value.slice(0, pos);
            const lineIndex = textBeforeCaret.split('\n').length - 1;
            const computed = window.getComputedStyle(textarea);
            const lineHeight = parseFloat(computed.lineHeight) || 19.5;
            const caretTop = lineIndex * lineHeight;
            const caretBottom = caretTop + lineHeight;
            const visibleHeight = textarea.clientHeight;
            if (caretBottom > textarea.scrollTop + visibleHeight)
                textarea.scrollTop = caretBottom - visibleHeight;
            else if (caretTop < textarea.scrollTop)
                textarea.scrollTop = caretTop;
            const siblings = boxEl.querySelectorAll('div, pre');
            siblings.forEach((el) => {
                const htmlEl = el as HTMLElement;
                if (
                    htmlEl !== textarea &&
                    htmlEl.scrollHeight > htmlEl.clientHeight
                )
                    htmlEl.scrollTop = textarea.scrollTop;
            });
        }
    });
}

export default function MentionDescriptionInput({
    value,
    onChange,
    placeholder = 'Description... (Type @ to mention)',
    chapters,
    characters,
    locations,
    organizations,
    items,
    lore,
    pendingEntities,
    knownCategoryMap,
    onRegisterPending,
    onRegisterKnownCategory,
    onCreateMentionEntity,
    onOpenMention,
}: Props) {
    const [text, setText] = useState(value || '');
    const [showOptions, setShowOptions] = useState(false);
    const [query, setQuery] = useState('');
    const [mentionIndex, setMentionIndex] = useState<number | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [dropdownCoords, setDropdownCoords] = useState({ top: 28, left: 8 });
    const [boxHeight, setBoxHeight] = useState<number>(MIN_DESC_HEIGHT);
    const [isResizing, setIsResizing] = useState(false);

    const boxRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const backdropRef = useRef<HTMLDivElement | null>(null);
    const atMarkerRef = useRef<HTMLSpanElement | null>(null);
    const userResizedRef = useRef(false);

    useEffect(() => {
        setText(value || '');
    }, [value]);
    useEffect(() => {
        setSelectedIndex(0);
    }, [query]);

    useEffect(() => {
        if (userResizedRef.current) return;
        const ta = textareaRef.current;
        if (!ta) return;
        const innerDefault = MIN_DESC_HEIGHT - 18;
        const overflowsDefault = ta.scrollHeight > innerDefault + 2;
        const next = overflowsDefault
            ? AUTO_EXPANDED_DESC_HEIGHT
            : MIN_DESC_HEIGHT;
        setBoxHeight((prev) => (prev === next ? prev : next));
    }, [text]);

    const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        userResizedRef.current = true;
        const startY = e.clientY;
        const startHeight = boxHeight;
        setIsResizing(true);
        const onMove = (ev: MouseEvent) => {
            const next = Math.min(
                MAX_DESC_HEIGHT,
                Math.max(MIN_DESC_HEIGHT, startHeight + (ev.clientY - startY))
            );
            setBoxHeight(next);
        };
        const onUp = () => {
            setIsResizing(false);
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const listByCategory = (category: MentionCategory): MentionEntity[] => {
        switch (category) {
            case 'Chapter':
                return (chapters || []).map((c) => ({
                    id: c.id,
                    name: c.title || 'Untitled Chapter',
                }));
            case 'Character':
                return characters || [];
            case 'Location':
                return locations || [];
            case 'Organization':
                return organizations || [];
            case 'Item':
                return items || [];
            case 'Lore':
                return lore || [];
        }
    };

    const doesEntityExist = (
        name: string,
        category?: MentionCategory
    ): boolean => {
        const lower = name.trim().toLowerCase();
        if (!lower) return false;
        const cats = category ? [category] : CATEGORIES;
        return cats.some((cat) =>
            listByCategory(cat).some((e) => e.name.toLowerCase() === lower)
        );
    };

    const getDynamicOptions = (): MentionOption[] => {
        const lowerQuery = query.toLowerCase();
        const parsed = parseColonCommand(query);
        if (parsed) {
            const searchTerm = parsed.name.trim().toLowerCase();
            const source = listByCategory(parsed.category);
            const matched = source
                .filter(
                    (e) =>
                        !searchTerm || e.name.toLowerCase().includes(searchTerm)
                )
                .map((e) => ({
                    id: e.id,
                    name: e.name,
                    category: parsed.category.toUpperCase(),
                    type: (parsed.category === 'Chapter'
                        ? 'chapter'
                        : 'entity') as 'chapter' | 'entity',
                    targetCategory: parsed.category,
                }));
            const cleanName = parsed.name.trim();
            if (
                cleanName &&
                !source.some(
                    (e) => e.name.toLowerCase() === cleanName.toLowerCase()
                )
            ) {
                return [
                    {
                        id: `create-${parsed.category}-${cleanName}`,
                        name: cleanName,
                        category: `NEW ${parsed.category.toUpperCase()}`,
                        type: 'create',
                        targetCategory: parsed.category,
                    },
                    ...matched,
                ];
            }
            return matched;
        }
        const all: MentionOption[] = CATEGORIES.flatMap((cat) =>
            listByCategory(cat).map((e) => ({
                id: e.id,
                name: e.name,
                category: cat.toUpperCase(),
                type: (cat === 'Chapter' ? 'chapter' : 'entity') as
                    'chapter' | 'entity',
                targetCategory: cat,
            }))
        );
        if (!lowerQuery) return all;
        return all.filter((i) => i.name.toLowerCase().includes(lowerQuery));
    };

    const filteredOptions = getDynamicOptions();

    const updateDropdownPosition = () => {
        if (atMarkerRef.current && backdropRef.current) {
            setDropdownCoords({
                top:
                    atMarkerRef.current.offsetTop -
                    backdropRef.current.scrollTop +
                    atMarkerRef.current.offsetHeight +
                    4,
                left:
                    atMarkerRef.current.offsetLeft -
                    backdropRef.current.scrollLeft,
            });
        }
    };
    useEffect(() => {
        if (showOptions) updateDropdownPosition();
    }, [text, showOptions, mentionIndex, query]);

    const handleScroll = () => {
        if (textareaRef.current && backdropRef.current) {
            backdropRef.current.scrollTop = textareaRef.current.scrollTop;
            backdropRef.current.scrollLeft = textareaRef.current.scrollLeft;
            if (showOptions) updateDropdownPosition();
        }
    };

    const checkTrigger = (val: string, cursorPos: number) => {
        const before = val.slice(0, cursorPos);
        const at = before.lastIndexOf('@');
        if (at !== -1) {
            const prev = at > 0 ? before[at - 1] : ' ';
            if (/\s/.test(prev)) {
                const q = before.slice(at + 1);
                if (!q.includes('\n') && !q.includes(' ')) {
                    setShowOptions(true);
                    setQuery(q);
                    setMentionIndex(at);
                    return;
                }
            }
        }
        setShowOptions(false);
        setQuery('');
        setMentionIndex(null);
    };

    const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        const pos = e.target.selectionStart ?? val.length;
        setText(val);
        onChange(val);
        checkTrigger(val, pos);
        autoScrollCaretInBox(boxRef.current);
    };

    const finalizeColonMention = (
        entityName: string,
        category: MentionCategory,
        appendSpace = true
    ) => {
        if (mentionIndex === null || !textareaRef.current) return;
        const cleanName = entityName.trim();
        if (!cleanName) return;
        onRegisterKnownCategory(cleanName, category);
        if (!doesEntityExist(cleanName, category))
            onRegisterPending(cleanName, category);
        const cursorPos = textareaRef.current.selectionStart ?? text.length;
        const beforeMention = text.slice(0, mentionIndex);
        const afterMention = text.slice(cursorPos);
        const needsLeadingSpace =
            beforeMention.length > 0 && !/\s$/.test(beforeMention);
        const insertStr = `${needsLeadingSpace ? ' ' : ''}${cleanName}${appendSpace ? ' ' : ''}`;
        const updated = `${beforeMention}${insertStr}${afterMention}`;
        setText(updated);
        onChange(updated);
        setShowOptions(false);
        setQuery('');
        setMentionIndex(null);
        setTimeout(() => {
            if (textareaRef.current) {
                const newPos = beforeMention.length + insertStr.length;
                textareaRef.current.focus();
                textareaRef.current.setSelectionRange(newPos, newPos);
                autoScrollCaretInBox(boxRef.current);
            }
        }, 0);
    };

    const selectOption = (option: MentionOption) => {
        if (mentionIndex === null || !textareaRef.current) return;
        if (option.category === 'COMMAND') return;
        if (option.targetCategory)
            onRegisterKnownCategory(option.name, option.targetCategory);
        if (option.type === 'create' && option.targetCategory) {
            finalizeColonMention(option.name, option.targetCategory, true);
            return;
        }
        const cursorPos = textareaRef.current.selectionStart ?? text.length;
        const beforeMention = text.slice(0, mentionIndex);
        const afterMention = text.slice(cursorPos);
        const needsLeadingSpace =
            beforeMention.length > 0 && !/\s$/.test(beforeMention);
        const insertName = `${needsLeadingSpace ? ' ' : ''}${option.name} `;
        const updated = `${beforeMention}${insertName}${afterMention}`;
        setText(updated);
        onChange(updated);
        setShowOptions(false);
        setQuery('');
        setMentionIndex(null);
        setTimeout(() => {
            if (textareaRef.current) {
                const newPos = beforeMention.length + insertName.length;
                textareaRef.current.focus();
                textareaRef.current.setSelectionRange(newPos, newPos);
                autoScrollCaretInBox(boxRef.current);
            }
        }, 0);
    };
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (
            (e.key === ' ' || e.key === 'Enter') &&
            showOptions &&
            mentionIndex !== null
        ) {
            const parsed = parseColonCommand(query);
            if (parsed && parsed.name.trim().length > 0) {
                e.preventDefault();
                if (
                    e.key === 'Enter' &&
                    filteredOptions[selectedIndex] &&
                    filteredOptions[selectedIndex].type !== 'create'
                ) {
                    selectOption(filteredOptions[selectedIndex]);
                } else {
                    finalizeColonMention(
                        parsed.name.trim(),
                        parsed.category,
                        true
                    );
                }
                return;
            }
        }

        if (e.key === 'Backspace' && textareaRef.current && !showOptions) {
            const cursorPos = textareaRef.current.selectionStart;
            const selectionEnd = textareaRef.current.selectionEnd;
            if (cursorPos !== selectionEnd) return;
            const allKnownNames = [
                ...(characters || []).map((c) => c.name),
                ...(chapters || []).map((c) => c.title),
                ...(locations || []).map((l) => l.name),
                ...(organizations || []).map((o) => o.name),
                ...(items || []).map((i) => i.name),
                ...(lore || []).map((lr) => lr.name),
                ...Object.keys(pendingEntities),
                ...Object.keys(knownCategoryMap),
            ].sort((a, b) => b.length - a.length);
            for (const name of allKnownNames) {
                const nameIndex = text.lastIndexOf(name, cursorPos);
                if (
                    nameIndex !== -1 &&
                    cursorPos > nameIndex &&
                    cursorPos <= nameIndex + name.length + 1
                ) {
                    const charBefore =
                        nameIndex > 0 ? text[nameIndex - 1] : ' ';
                    const charAfter =
                        nameIndex + name.length < text.length
                            ? text[nameIndex + name.length]
                            : ' ';
                    if (/\s/.test(charBefore) && /\s/.test(charAfter)) {
                        e.preventDefault();
                        const updated =
                            text.slice(0, nameIndex) +
                            text.slice(nameIndex + name.length);
                        setText(updated);
                        onChange(updated);
                        setTimeout(() => {
                            if (textareaRef.current) {
                                textareaRef.current.setSelectionRange(
                                    nameIndex,
                                    nameIndex
                                );
                                autoScrollCaretInBox(boxRef.current);
                            }
                        }, 0);
                        return;
                    }
                }
            }
        }

        if (!showOptions || filteredOptions.length === 0) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((p) => (p + 1) % filteredOptions.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(
                (p) => (p - 1 + filteredOptions.length) % filteredOptions.length
            );
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            selectOption(filteredOptions[selectedIndex]);
        } else if (e.key === 'Escape') setShowOptions(false);
    };

    const handleMentionClick = async (part: string) => {
        const clean = part.trim();
        const lower = clean.toLowerCase();
        const knownCatKey = Object.keys(knownCategoryMap).find(
            (k) => k.toLowerCase() === lower
        );
        const preferred = knownCatKey
            ? knownCategoryMap[knownCatKey]
            : undefined;
        const tryOpen = (cat: MentionCategory): boolean => {
            const m = listByCategory(cat).find(
                (e) => e.name.toLowerCase() === lower
            );
            if (!m) return false;
            onOpenMention(m.name, cat, m.id);
            return true;
        };
        if (preferred && tryOpen(preferred)) return;
        for (const cat of CATEGORIES) {
            if (tryOpen(cat)) return;
        }
        const pendingKey = Object.keys(pendingEntities).find(
            (k) => k.toLowerCase() === lower
        );
        const target: MentionCategory = pendingKey
            ? pendingEntities[pendingKey]
            : preferred || 'Lore';
        await onCreateMentionEntity(clean, target);
    };

    const highlightSegment = (segment: string, keyPrefix: string) => {
        if (!segment) return null;
        const existingNames = CATEGORIES.flatMap((cat) =>
            listByCategory(cat).map((e) => e.name)
        );
        const pendingNames = Object.keys(pendingEntities);
        const knownNames = Object.keys(knownCategoryMap);
        const allKnown = [...existingNames, ...pendingNames, ...knownNames];
        const escaped = Array.from(new Set(allKnown))
            .map((n) => n.trim())
            .filter(Boolean)
            .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .sort((a, b) => b.length - a.length);
        if (escaped.length === 0) return <span key={keyPrefix}>{segment}</span>;
        const regex = new RegExp(
            `(?<![\\w@:])(${escaped.join('|')})(?![\\w:])`,
            'g'
        );
        const parts = segment.split(regex);
        return parts.map((part, index) => {
            const isToken = index % 2 === 1;
            if (!isToken)
                return <span key={`${keyPrefix}-${index}`}>{part}</span>;
            const exists = existingNames.some(
                (n) => n.toLowerCase() === part.toLowerCase()
            );
            const pending = pendingNames.some(
                (n) => n.toLowerCase() === part.toLowerCase()
            );
            const known = knownNames.some(
                (n) => n.toLowerCase() === part.toLowerCase()
            );
            if (!(exists || pending || known))
                return <span key={`${keyPrefix}-${index}`}>{part}</span>;
            const linkColor = exists ? '#ff8c00' : '#ef4444';
            return (
                <span
                    key={`${keyPrefix}-${index}`}
                    onMouseDown={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        await handleMentionClick(part);
                    }}
                    style={{
                        color: linkColor,
                        backgroundColor: 'transparent',
                        textDecoration: 'underline',
                        textDecorationColor: linkColor,
                        textUnderlineOffset: '3px',
                        cursor: 'pointer',
                        pointerEvents: 'auto',
                        position: 'relative',
                        zIndex: 4,
                    }}
                    title={
                        exists ? `Open ${part}` : `Click to create "${part}"`
                    }
                >
                    {part}
                </span>
            );
        });
    };

    const renderBackdropContent = () => {
        if (!text)
            return <span style={{ color: '#6b7280' }}>{placeholder}</span>;
        if (
            showOptions &&
            mentionIndex !== null &&
            text[mentionIndex] === '@'
        ) {
            const beforeAt = text.slice(0, mentionIndex);
            const activeTokenEnd = mentionIndex + 1 + query.length;
            const activeTypingText = text.slice(mentionIndex, activeTokenEnd);
            const afterActiveToken = text.slice(activeTokenEnd);
            return (
                <>
                    {highlightSegment(beforeAt, 'before')}
                    <span
                        ref={atMarkerRef}
                        style={{ color: '#d4d4d4', textDecoration: 'none' }}
                    >
                        {activeTypingText}
                    </span>
                    {highlightSegment(afterActiveToken, 'after')}
                </>
            );
        }
        return highlightSegment(text, 'full');
    };

    const innerEditorHeight = Math.max(40, boxHeight - 24);

    return (
        <div className={styles['mention-desc-wrap']}>
            <div
                ref={boxRef}
                className={styles['mention-desc-box']}
                style={{
                    height: boxHeight,
                    minHeight: MIN_DESC_HEIGHT,
                    maxHeight: MAX_DESC_HEIGHT,
                    position: 'relative',
                    overflow: 'visible',
                    ['--desc-inner-height' as any]: `${innerEditorHeight}px`,
                }}
            >
                <div
                    style={{
                        position: 'relative',
                        height: innerEditorHeight,
                        minHeight: 40,
                        overflow: 'hidden',
                    }}
                >
                    <div
                        ref={backdropRef}
                        aria-hidden="true"
                        style={{
                            position: 'absolute',
                            inset: 0,
                            padding: '6px 18px 8px 8px',
                            color: '#d4d4d4',
                            fontSize: '13px',
                            lineHeight: '1.5',
                            fontFamily: 'inherit',
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'break-word',
                            wordBreak: 'break-word',
                            overflow: 'hidden',
                            pointerEvents: 'none',
                            zIndex: 1,
                            boxSizing: 'border-box',
                        }}
                    >
                        {renderBackdropContent()}
                        {text.endsWith('\n') ? <br /> : null}
                    </div>
                    <textarea
                        ref={textareaRef}
                        value={text}
                        onChange={handleTextChange}
                        onKeyDown={handleKeyDown}
                        onScroll={handleScroll}
                        onKeyUp={() => {
                            if (textareaRef.current)
                                checkTrigger(
                                    text,
                                    textareaRef.current.selectionStart ??
                                        text.length
                                );
                        }}
                        onClick={() => {
                            if (textareaRef.current)
                                checkTrigger(
                                    text,
                                    textareaRef.current.selectionStart ??
                                        text.length
                                );
                        }}
                        placeholder={placeholder}
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            margin: 0,
                            padding: '6px 18px 8px 8px',
                            background: 'transparent',
                            color: 'transparent',
                            caretColor: '#f3f4f6',
                            border: 'none',
                            outline: 'none',
                            resize: 'none',
                            overflowY: 'auto',
                            overflowX: 'hidden',
                            fontSize: '13px',
                            lineHeight: '1.5',
                            fontFamily: 'inherit',
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'break-word',
                            wordBreak: 'break-word',
                            zIndex: 2,
                            boxSizing: 'border-box',
                            WebkitTextFillColor: 'transparent' as any,
                        }}
                    />
                </div>

                {showOptions && filteredOptions.length > 0 && (
                    <div
                        role="listbox"
                        style={{
                            position: 'absolute',
                            top: dropdownCoords.top,
                            left: dropdownCoords.left,
                            backgroundColor: '#252526',
                            border: '1px solid #454545',
                            borderRadius: '4px',
                            zIndex: 9999,
                            width: 'max-content',
                            minWidth: '220px',
                            maxHeight: '180px',
                            overflowY: 'auto',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                        }}
                    >
                        {filteredOptions.map((option, index) => (
                            <div
                                key={`${option.category}-${option.id}-${index}`}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    selectOption(option);
                                }}
                                onMouseEnter={() => setSelectedIndex(index)}
                                style={{
                                    padding: '6px 10px',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                    color: '#cccccc',
                                    borderBottom: '1px solid #333',
                                    backgroundColor:
                                        index === selectedIndex
                                            ? '#04395e'
                                            : 'transparent',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    gap: '16px',
                                    alignItems: 'center',
                                }}
                            >
                                <span
                                    style={{
                                        color:
                                            index === selectedIndex
                                                ? '#ffffff'
                                                : '#cccccc',
                                        fontWeight:
                                            option.type === 'create'
                                                ? 700
                                                : 500,
                                    }}
                                >
                                    {option.type === 'create'
                                        ? `Create "${option.name}"`
                                        : option.name}
                                </span>
                                {option.category && (
                                    <span
                                        style={{
                                            fontSize: '9px',
                                            padding: '2px 4px',
                                            borderRadius: '3px',
                                            backgroundColor:
                                                option.type === 'create'
                                                    ? '#0e639c'
                                                    : '#333',
                                            color:
                                                option.type === 'create'
                                                    ? '#ffffff'
                                                    : '#a0a0a0',
                                            fontWeight: 'bold',
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.5px',
                                            flexShrink: 0,
                                        }}
                                    >
                                        {option.category}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
                <div
                    className={`${styles['desc-resize-handle']}${isResizing ? ` ${styles.active}` : ''}`}
                    onMouseDown={startResize}
                    title="Drag to resize"
                />
            </div>
        </div>
    );
}
