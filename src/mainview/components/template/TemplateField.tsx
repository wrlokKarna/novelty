import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import {
    IconCheck,
    IconPencil,
    IconPhoto,
    IconSearch,
    IconX,
} from '@tabler/icons-react';
import { useProject } from '@/mainview/contexts/ProjectContext';
import { beatsDb } from '@/mainview/services/db';
import type { CompendiumCategory } from '../../../shared/types/project/compendium';
import type {
    FieldDefinition,
    ResolvedField,
} from '../../../shared/types/project/templates';
import useDebounce from '../../hooks/debounced';
import type { TreeEdge } from '../../templates/tree';
import { getTreeRelations, TREE_PRESETS } from '../../templates/tree';
import { RichTextEditor } from '../RichTextEditor';
import TreeFieldEditor from '../TreeFieldEditor';
import TreeRelationsEditor from '../TreeRelationsEditor';
import VisibilityEditor from '../VisibilityEditor';
import type { DragHandleProps } from './layout/FieldLayoutGrid';
import styles from './TemplateField.module.css';

export type EntryRef = { id: string; name: string };

export type StoryBeatRef = {
    id: string;
    title: string;
    beatType?: string;
    eventType?: string;
};

export type ViewProps = {
    field: ResolvedField;
    index: number;
    value?: unknown;
    onChange?: (value: unknown) => void;
    entry?: { id: string; name: string };
    characters?: EntryRef[];
    locations?: EntryRef[];
    organizations?: EntryRef[];
    items?: EntryRef[];
    loreEntries?: EntryRef[];
    storyBeats?: StoryBeatRef[];
    selectedBeatId?: string | null;
    onSelectBeat?: (fieldName: string, beat: StoryBeatRef | null) => void;
};

export type EditProps = {
    field: ResolvedField;
    index: number;
    fields: FieldDefinition[];
    inherited?: boolean;
    editField: (index: number, updates: Partial<FieldDefinition>) => void;
    commitField: (index: number, updates: Partial<FieldDefinition>) => void;
    commitPending: () => void;
    commitOnEnter: (e: ReactKeyboardEvent) => void;
    onRemove: (index: number) => void;
    // Drag handlers from the layout grid, attached to the card's drag icon.
    dragHandleProps?: DragHandleProps;
};

export type TemplateFieldProps =
    ({ mode: 'view' } & ViewProps) | ({ mode: 'edit' } & EditProps);

const ALL_CATEGORIES: CompendiumCategory[] = [
    'character',
    'location',
    'organization',
    'item',
    'lore',
];

// Fields without a stored span default to a full row. A span saved against a
// wider layout is clamped by the layout grid to the active column count.
function useClickOutside<T extends HTMLElement>(
    ref: React.RefObject<T | null>,
    handler: () => void
) {
    const handlerRef = useRef(handler);
    handlerRef.current = handler;
    useEffect(() => {
        function listener(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                handlerRef.current();
            }
        }
        document.addEventListener('mousedown', listener);
        return () => document.removeEventListener('mousedown', listener);
    }, [ref]);
}

function entriesForCategory(
    category: CompendiumCategory,
    lists: Pick<
        ViewProps,
        'characters' | 'locations' | 'organizations' | 'items' | 'loreEntries'
    >
): EntryRef[] {
    switch (category) {
        case 'character':
            return lists.characters ?? [];
        case 'location':
            return lists.locations ?? [];
        case 'organization':
            return lists.organizations ?? [];
        case 'item':
            return lists.items ?? [];
        case 'lore':
            return lists.loreEntries ?? [];
        default:
            return [];
    }
}

/* -------------------------------------------------------------------------- */
/*  View shell                                                                */
/* -------------------------------------------------------------------------- */

function ViewShell({
    field,
    index,
    storyBeats: propStoryBeats,
    selectedBeatId: propSelectedBeatId,
    onSelectBeat,
    children,
}: Pick<
    ViewProps,
    'field' | 'index' | 'storyBeats' | 'selectedBeatId' | 'onSelectBeat'
> & { children: ReactNode }) {
    const style: React.CSSProperties = {
        gridColumn: field.span ? `span ${field.span}` : '1 / -1',
    };

    const projectCtx = useProject() as {
        projectId?: string | null;
        project?: {
            id?: string;
            storyBeats?: StoryBeatRef[];
            storybeats?: StoryBeatRef[];
        } | null;
        currentProject?: {
            id?: string;
            storyBeats?: StoryBeatRef[];
            storybeats?: StoryBeatRef[];
        } | null;
        activeProject?: {
            id?: string;
        } | null;
        storyBeats?: StoryBeatRef[];
        storybeats?: StoryBeatRef[];
    };

    const projectId =
        projectCtx?.project?.id ??
        projectCtx?.currentProject?.id ??
        projectCtx?.activeProject?.id ??
        projectCtx?.projectId ??
        null;

    const [fetchedBeats, setFetchedBeats] = useState<StoryBeatRef[]>([]);
    const [hoveredBeatId, setHoveredBeatId] = useState<string | null>(null);

    const loadBeats = useCallback(async () => {
        if (!projectId) {
            setFetchedBeats([]);
            return;
        }
        try {
            const list = await beatsDb.list(projectId);
            const filtered = (list ?? []).filter(
                (b) => b.eventType === 'story_beat' || !!b.beatType
            );
            setFetchedBeats(filtered);
        } catch {
            // Keep existing beats if fetch fails
        }
    }, [projectId]);

    useEffect(() => {
        if (!propStoryBeats) {
            void loadBeats();
        }
    }, [propStoryBeats, loadBeats]);

    const availableBeats: StoryBeatRef[] =
        propStoryBeats ??
        (fetchedBeats.length > 0
            ? fetchedBeats
            : (projectCtx?.storyBeats ??
              projectCtx?.storybeats ??
              projectCtx?.project?.storyBeats ??
              projectCtx?.project?.storybeats ??
              projectCtx?.currentProject?.storyBeats ??
              projectCtx?.currentProject?.storybeats ??
              []));

    const [dotOn, setDotOn] = useState(Boolean(propSelectedBeatId));
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [beatQuery, setBeatQuery] = useState('');
    const [localBeatId, setLocalBeatId] = useState<string | null>(
        propSelectedBeatId ?? null
    );

    const beatPickerRef = useRef<HTMLDivElement>(null);
    useClickOutside(beatPickerRef, () => {
        setDropdownOpen(false);
        if (!localBeatId) {
            setDotOn(false);
        }
    });

    useEffect(() => {
        if (propSelectedBeatId !== undefined) {
            setLocalBeatId(propSelectedBeatId);
            setDotOn(Boolean(propSelectedBeatId));
        }
    }, [propSelectedBeatId]);

    const filteredBeats = availableBeats.filter((beat) => {
        const title = (beat.title || 'New Beat').toLowerCase();
        const type = (beat.beatType || '').toLowerCase();
        const q = beatQuery.trim().toLowerCase();
        return !q || title.includes(q) || type.includes(q);
    });

    const activeBeat = availableBeats.find((b) => b.id === localBeatId) ?? null;

    const handleToggleDot = () => {
        if (dotOn) {
            setDotOn(false);
            setDropdownOpen(false);
            setBeatQuery('');
            setLocalBeatId(null);
            onSelectBeat?.(field.name, null);
        } else {
            if (!propStoryBeats) {
                void loadBeats();
            }
            setDotOn(true);
            setDropdownOpen(true);
            setBeatQuery('');
        }
    };

    const handleToggleBadge = () => {
        setDropdownOpen((prev) => {
            const next = !prev;
            if (next && !propStoryBeats) {
                void loadBeats();
            }
            return next;
        });
    };

    const handlePickBeat = (beat: StoryBeatRef) => {
        setLocalBeatId(beat.id);
        setDotOn(true);
        setDropdownOpen(false);
        setBeatQuery('');
        onSelectBeat?.(field.name, beat);
    };

    return (
        <div
            className={`${styles.tmplField} ${styles.tmplFieldView} ${styles.field}`}
            style={style}
        >
            <div
                className={styles.fieldViewCard}
                ref={beatPickerRef}
                style={{ position: 'relative' }}
            >
                <div
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                    }}
                >
                    <label
                        className={styles.fieldLabel}
                        htmlFor={field.label + index}
                    >
                        {field.label}
                    </label>

                    <button
                        type="button"
                        onClick={handleToggleDot}
                        title={
                            dotOn
                                ? 'Beat link ON (Click to turn off)'
                                : 'Link to Story Beat (Click to turn on)'
                        }
                        aria-pressed={dotOn}
                        style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            padding: 0,
                            border: dotOn
                                ? '2px solid #3b82f6'
                                : '1.5px solid #6b7280',
                            backgroundColor: dotOn ? '#3b82f6' : 'transparent',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            flexShrink: 0,
                        }}
                    />

                    {dotOn && activeBeat && (
                        <button
                            type="button"
                            onClick={handleToggleBadge}
                            style={{
                                fontSize: '11px',
                                fontWeight: 500,
                                padding: '2px 8px',
                                borderRadius: '999px',
                                backgroundColor: 'rgba(59, 130, 246, 0.14)',
                                color: '#60a5fa',
                                border: '1px solid rgba(59, 130, 246, 0.35)',
                                cursor: 'pointer',
                                lineHeight: 1.3,
                                transition: 'background-color 0.15s ease',
                            }}
                        >
                            {activeBeat.title || 'New Beat'}
                        </button>
                    )}
                </div>

                {dotOn && dropdownOpen && (
                    <div
                        onWheel={(e) => e.stopPropagation()}
                        style={{
                            position: 'absolute',
                            top: 'calc(100% + 6px)',
                            left: 0,
                            width: '272px',
                            maxHeight: '280px',
                            display: 'flex',
                            flexDirection: 'column',
                            zIndex: 120,
                            backgroundColor: '#18181b',
                            border: '1px solid #2e2e33',
                            borderRadius: '8px',
                            boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)',
                            overflow: 'hidden',
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '8px 10px',
                                borderBottom: '1px solid #27272a',
                                backgroundColor: '#141417',
                                flexShrink: 0,
                            }}
                        >
                            <IconSearch
                                size={14}
                                style={{ color: '#71717a', flexShrink: 0 }}
                            />
                            <input
                                autoFocus
                                type="text"
                                value={beatQuery}
                                onChange={(e) => setBeatQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setDropdownOpen(false);
                                        if (!localBeatId) setDotOn(false);
                                    }
                                }}
                                placeholder="Search Story Beats..."
                                style={{
                                    width: '100%',
                                    background: 'transparent',
                                    border: 'none',
                                    outline: 'none',
                                    color: '#f4f4f5',
                                    fontSize: '12px',
                                }}
                            />
                            {beatQuery && (
                                <button
                                    type="button"
                                    onClick={() => setBeatQuery('')}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#a1a1aa',
                                        cursor: 'pointer',
                                        padding: '2px',
                                    }}
                                >
                                    <IconX size={12} />
                                </button>
                            )}
                        </div>

                        <div
                            onWheel={(e) => e.stopPropagation()}
                            style={{
                                flex: 1,
                                minHeight: 0,
                                maxHeight: '220px',
                                overflowY: 'auto',
                                overscrollBehavior: 'contain',
                                padding: '5px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                            }}
                        >
                            {filteredBeats.length === 0 ? (
                                <div
                                    style={{
                                        padding: '14px 10px',
                                        fontSize: '12px',
                                        color: '#71717a',
                                        textAlign: 'center',
                                    }}
                                >
                                    No story beats found
                                </div>
                            ) : (
                                filteredBeats.map((beat) => {
                                    const isSelected = beat.id === localBeatId;
                                    const isHovered = beat.id === hoveredBeatId;
                                    return (
                                        <button
                                            key={beat.id}
                                            type="button"
                                            onClick={() => handlePickBeat(beat)}
                                            onMouseEnter={() =>
                                                setHoveredBeatId(beat.id)
                                            }
                                            onMouseLeave={() =>
                                                setHoveredBeatId(null)
                                            }
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: '8px',
                                                width: '100%',
                                                flexShrink: 0,
                                                textAlign: 'left',
                                                padding: '7px 9px',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                border: isSelected
                                                    ? '1px solid rgba(59, 130, 246, 0.45)'
                                                    : '1px solid transparent',
                                                backgroundColor: isSelected
                                                    ? 'rgba(59, 130, 246, 0.14)'
                                                    : isHovered
                                                      ? '#232329'
                                                      : 'transparent',
                                                color: isSelected
                                                    ? '#93c5fd'
                                                    : '#e4e4e7',
                                                cursor: 'pointer',
                                                transition:
                                                    'background-color 0.12s ease, border-color 0.12s ease',
                                            }}
                                        >
                                            <span
                                                style={{
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                    fontWeight: isSelected
                                                        ? 500
                                                        : 400,
                                                }}
                                            >
                                                {beat.title || 'New Beat'}
                                            </span>
                                            <span
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                {beat.beatType && (
                                                    <span
                                                        style={{
                                                            fontSize: '10px',
                                                            padding: '1px 6px',
                                                            borderRadius:
                                                                '999px',
                                                            backgroundColor:
                                                                'rgba(255, 255, 255, 0.06)',
                                                            color: '#a1a1aa',
                                                            textTransform:
                                                                'capitalize',
                                                        }}
                                                    >
                                                        {beat.beatType.replace(
                                                            /[-_]/g,
                                                            ' '
                                                        )}
                                                    </span>
                                                )}
                                                {isSelected && (
                                                    <IconCheck
                                                        size={13}
                                                        style={{
                                                            color: '#60a5fa',
                                                        }}
                                                    />
                                                )}
                                            </span>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </div>
            {children}
        </div>
    );
}

function OptionDropdown({
    options,
    selected = [],
    onPick,
}: {
    options: string[];
    selected?: string[];
    onPick: (option: string) => void;
}) {
    return (
        <div className={styles.dropdown}>
            <div className={styles.options}>
                {options.map((option) => (
                    <button
                        key={option}
                        type="button"
                        className={`${styles.option} ${
                            selected.includes(option) ? styles.selected : ''
                        }`}
                        onClick={() => onPick(option)}
                    >
                        <span>{option}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/*  View controls                                                             */
/* -------------------------------------------------------------------------- */

function FieldText(props: ViewProps) {
    const { field, index, value, onChange } = props;
    const [local, setLocal] = useState((value as string) ?? '');
    const debounced = useDebounce(local, 300);
    const lastEmitted = useRef(value);

    useEffect(() => {
        if (debounced !== lastEmitted.current) {
            lastEmitted.current = debounced;
            onChange?.(debounced);
        }
    }, [debounced, onChange]);

    useEffect(() => {
        if (value !== local && value !== debounced) {
            setLocal((value as string) ?? '');
            lastEmitted.current = value;
        }
    }, [value]);

    return (
        <ViewShell {...props}>
            <input
                id={field.label + index}
                type="text"
                className={styles.textInput}
                placeholder={field.label}
                value={local}
                onChange={(e) => setLocal(e.target.value)}
            />
        </ViewShell>
    );
}

function FieldNumber(props: ViewProps) {
    const { field, index, value, onChange } = props;
    const [local, setLocal] = useState(
        value === undefined || value === null ? '' : String(value)
    );
    const debounced = useDebounce(local, 300);
    const lastEmitted = useRef(value);

    useEffect(() => {
        const num = debounced === '' ? undefined : Number(debounced);
        if (num !== lastEmitted.current) {
            lastEmitted.current = num;
            onChange?.(num);
        }
    }, [debounced, onChange]);

    useEffect(() => {
        const currentStr =
            value === undefined || value === null ? '' : String(value);
        if (currentStr !== local && currentStr !== debounced) {
            setLocal(currentStr);
            lastEmitted.current = value;
        }
    }, [value]);

    return (
        <ViewShell {...props}>
            <input
                id={field.label + index}
                type="number"
                className={styles.textInput}
                placeholder={field.label}
                value={local}
                onChange={(e) => setLocal(e.target.value)}
            />
        </ViewShell>
    );
}

function FieldTextArea(props: ViewProps) {
    const { field, index, value, onChange } = props;
    const [local, setLocal] = useState((value as string) ?? '');
    const debounced = useDebounce(local, 300);
    const lastEmitted = useRef(value);

    useEffect(() => {
        if (debounced !== lastEmitted.current) {
            lastEmitted.current = debounced;
            onChange?.(debounced);
        }
    }, [debounced, onChange]);

    useEffect(() => {
        if (value !== local && value !== debounced) {
            setLocal((value as string) ?? '');
            lastEmitted.current = value;
        }
    }, [value]);

    return (
        <ViewShell {...props}>
            <textarea
                id={field.label + index}
                className={styles.textarea}
                placeholder="Describe this entity... (use / to reference)"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
            />
        </ViewShell>
    );
}

function FieldRichText(props: ViewProps) {
    const { field, value, onChange } = props;
    const timerRef = useRef<ReturnType<typeof setTimeout>>();
    const debouncedOnChange = useCallback(
        (content: string) => {
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => {
                onChange?.(content);
            }, 400);
        },
        [onChange]
    );

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    return (
        <ViewShell {...props}>
            <RichTextEditor
                tabId={`richtext-${field.name}`}
                initialContent={(value as string) ?? null}
                onChange={debouncedOnChange}
            />
        </ViewShell>
    );
}

function FieldDate(props: ViewProps) {
    const { field, index, value, onChange } = props;
    return (
        <ViewShell {...props}>
            <input
                id={field.label + index}
                type="date"
                className={`${styles.textInput} ${styles.dateInput}`}
                value={(value as string) ?? ''}
                onChange={(e) => onChange?.(e.target.value)}
            />
        </ViewShell>
    );
}

function FieldColor(props: ViewProps) {
    const { value, onChange } = props;
    const color = (value as string) ?? '#000000';
    return (
        <ViewShell {...props}>
            <div className={styles.colorPicker}>
                <input
                    type="color"
                    className={styles.colorInput}
                    value={color}
                    onChange={(e) => onChange?.(e.target.value)}
                />
                <span className={styles.colorValue}>{color}</span>
            </div>
        </ViewShell>
    );
}

function FieldRange(props: ViewProps) {
    const { field, value, onChange } = props;
    const min = field.rangeMin ?? 0;
    const max = field.rangeMax ?? 100;
    const step = field.rangeStep ?? 1;
    const current = (value as number) ?? min;

    const [local, setLocal] = useState(current);
    const debounced = useDebounce(local, 200);
    const lastEmitted = useRef(value);

    useEffect(() => {
        if (debounced !== lastEmitted.current) {
            lastEmitted.current = debounced;
            onChange?.(debounced);
        }
    }, [debounced, onChange]);

    useEffect(() => {
        if (value !== local && value !== debounced) {
            const next = (value as number) ?? min;
            setLocal(next);
            lastEmitted.current = value;
        }
    }, [value, min]);

    return (
        <ViewShell {...props}>
            <div className={styles.rangeWrap}>
                <input
                    type="range"
                    className={styles.rangeInput}
                    min={min}
                    max={max}
                    step={step}
                    value={local}
                    onChange={(e) => setLocal(Number(e.target.value))}
                />
                <span className={styles.rangeValue}>{local}</span>
            </div>
        </ViewShell>
    );
}

function FieldCheckbox(props: ViewProps) {
    const { field, index, value, onChange } = props;
    return (
        <ViewShell {...props}>
            <input
                id={field.label + index}
                type="checkbox"
                className={styles.checkbox}
                checked={Boolean(value)}
                onChange={(e) => onChange?.(e.target.checked)}
            />
        </ViewShell>
    );
}

function FieldToggle(props: ViewProps) {
    const { field, index, value, onChange } = props;
    return (
        <ViewShell {...props}>
            <input
                id={field.label + index}
                type="checkbox"
                className={styles.toggle}
                checked={Boolean(value)}
                onChange={(e) => onChange?.(e.target.checked)}
            />
        </ViewShell>
    );
}

function FieldFile(props: ViewProps) {
    const { value, onChange } = props;
    const fileName = value as string | undefined;
    return (
        <ViewShell {...props}>
            <div className={styles.filePicker}>
                <input
                    type="file"
                    className={styles.fileInput}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onChange?.(file.name);
                    }}
                />
                {fileName && (
                    <div className={styles.filePreview}>
                        <IconPhoto size={24} />
                        <span>{fileName}</span>
                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => onChange?.(undefined)}
                        >
                            <IconX size={16} />
                        </button>
                    </div>
                )}
            </div>
        </ViewShell>
    );
}

function FieldPortrait(props: ViewProps) {
    const { field, value, onChange } = props;
    const src = value as string | undefined;
    return (
        <ViewShell {...props}>
            <div className={styles.portraitBox}>
                {src ? (
                    <img
                        src={src}
                        alt={field.label}
                        className={styles.portraitImage}
                    />
                ) : (
                    <IconPhoto size={28} />
                )}
            </div>
            <input
                type="file"
                accept="image/*"
                className={styles.fileInput}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => onChange?.(reader.result as string);
                    reader.readAsDataURL(file);
                }}
            />
        </ViewShell>
    );
}

function FieldImages(props: ViewProps) {
    const { field, value, onChange } = props;
    const images = (value as string[]) ?? [];
    return (
        <ViewShell {...props}>
            {images.length > 0 && (
                <div className={styles.assetList}>
                    {images.map((img, i) => (
                        <div key={i} className={styles.assetItem}>
                            <img
                                src={img}
                                alt={`${field.label} ${i + 1}`}
                                className={styles.galleryThumb}
                            />
                            <button
                                type="button"
                                className={styles.iconBtn}
                                onClick={() =>
                                    onChange?.(
                                        images.filter((_, idx) => idx !== i)
                                    )
                                }
                            >
                                <IconX size={14} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
            <input
                type="file"
                accept="image/*"
                multiple
                className={styles.fileInput}
                onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length === 0) return;
                    let loaded = 0;
                    const next = [...images];
                    files.forEach((file) => {
                        const reader = new FileReader();
                        reader.onload = () => {
                            next.push(reader.result as string);
                            loaded += 1;
                            if (loaded === files.length) onChange?.(next);
                        };
                        reader.readAsDataURL(file);
                    });
                }}
            />
        </ViewShell>
    );
}

function FieldSelect(props: ViewProps) {
    const { field, value, onChange } = props;
    const options = field.options ?? [];
    const selected = (value as string) ?? null;
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    useClickOutside(containerRef, () => setOpen(false));

    const filtered = options.filter((option) =>
        option.toLowerCase().includes(query.trim().toLowerCase())
    );

    const selectOption = (option: string) => {
        onChange?.(option);
        setQuery('');
        setOpen(false);
    };

    const clearOption = () => {
        onChange?.(undefined);
        setQuery('');
    };

    const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const text = query.trim();
            if (text) {
                const match = options.find(
                    (o) => o.toLowerCase() === text.toLowerCase()
                );
                selectOption(match || text);
            } else {
                setOpen(false);
            }
        } else if (e.key === 'Escape') {
            setOpen(false);
        } else if (e.key === 'Backspace' && !query && selected !== null) {
            clearOption();
        }
    };

    return (
        <ViewShell {...props}>
            <div className={styles.multiselect} ref={containerRef}>
                <div
                    className={styles.selectcont}
                    onClick={() => setOpen(true)}
                >
                    {selected !== null && (
                        <span className={styles.optionPill}>
                            {selected}
                            <button
                                type="button"
                                className={styles.removeOpt}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    clearOption();
                                }}
                            >
                                ×
                            </button>
                        </span>
                    )}
                    <input
                        type="text"
                        className={styles.comboboxInput}
                        value={query}
                        placeholder={selected === null ? 'Select...' : ''}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setOpen(true);
                        }}
                        onFocus={() => setOpen(true)}
                        onKeyDown={handleKeyDown}
                    />
                </div>
                {open && filtered.length > 0 && (
                    <OptionDropdown
                        options={filtered}
                        selected={selected ? [selected] : []}
                        onPick={selectOption}
                    />
                )}
            </div>
        </ViewShell>
    );
}

function FieldMultiSelect(props: ViewProps) {
    const { field, value, onChange } = props;
    const options = field.options ?? [];
    const selected = (value as string[]) ?? [];
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    useClickOutside(containerRef, () => setOpen(false));

    const filtered = options.filter(
        (option) =>
            !selected.includes(option) &&
            option.toLowerCase().includes(query.trim().toLowerCase())
    );

    const selectOption = (option: string) => {
        onChange?.(
            selected.includes(option) ? selected : [...selected, option]
        );
        setQuery('');
        setOpen(true);
    };

    const removeOption = (option: string) => {
        onChange?.(selected.filter((o) => o !== option));
    };

    const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const text = query.trim();
            if (text) {
                const match = options.find(
                    (o) => o.toLowerCase() === text.toLowerCase()
                );
                selectOption(match || text);
            }
        } else if (e.key === 'Escape') {
            setOpen(false);
        } else if (e.key === 'Backspace' && !query && selected.length > 0) {
            removeOption(selected[selected.length - 1]);
        }
    };

    return (
        <ViewShell {...props}>
            <div className={styles.multiselect} ref={containerRef}>
                <div
                    className={styles.selectcont}
                    onClick={() => setOpen(true)}
                >
                    {selected.map((option) => (
                        <span key={option} className={styles.optionPill}>
                            {option}
                            <button
                                type="button"
                                className={styles.removeOpt}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    removeOption(option);
                                }}
                            >
                                ×
                            </button>
                        </span>
                    ))}
                    <input
                        type="text"
                        className={styles.comboboxInput}
                        value={query}
                        placeholder={
                            selected.length === 0 ? 'Select options...' : ''
                        }
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setOpen(true);
                        }}
                        onFocus={() => setOpen(true)}
                        onKeyDown={handleKeyDown}
                    />
                </div>
                {open && filtered.length > 0 && (
                    <OptionDropdown options={filtered} onPick={selectOption} />
                )}
            </div>
        </ViewShell>
    );
}

function FieldEntityLink(props: ViewProps) {
    const {
        field,
        value,
        onChange,
        characters,
        locations,
        organizations,
        items,
        loreEntries,
    } = props;
    const categories =
        field.entitylinkCategories && field.entitylinkCategories.length > 0
            ? field.entitylinkCategories
            : ALL_CATEGORIES;
    const [category, setCategory] = useState<CompendiumCategory>(categories[0]);
    const selected = value as string | undefined;

    const entries = entriesForCategory(category, {
        characters,
        locations,
        organizations,
        items,
        loreEntries,
    });
    const selectedEntry = entries.find((entry) => entry.id === selected);

    return (
        <ViewShell {...props}>
            <div className={styles.entityLink}>
                <select
                    className={styles.select}
                    value={category}
                    onChange={(e) =>
                        setCategory(e.target.value as CompendiumCategory)
                    }
                >
                    {categories.map((cat) => (
                        <option key={cat} value={cat}>
                            {cat}
                        </option>
                    ))}
                </select>
                <select
                    className={styles.select}
                    value={selected ?? ''}
                    onChange={(e) => onChange?.(e.target.value || undefined)}
                >
                    <option value="">Select {category}...</option>
                    {entries.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                            {entry.name}
                        </option>
                    ))}
                </select>
                {selectedEntry && (
                    <span className={styles.entityLinkName}>
                        → {selectedEntry.name}
                    </span>
                )}
            </div>
        </ViewShell>
    );
}

function FieldTree(props: ViewProps) {
    const {
        field,
        value,
        onChange,
        entry,
        characters,
        locations,
        organizations,
        items,
        loreEntries,
    } = props;
    const edges = (value as TreeEdge[]) ?? [];
    return (
        <ViewShell {...props}>
            <TreeFieldEditor
                edges={edges}
                entryId={entry?.id ?? ''}
                entryName={entry?.name ?? field.label}
                allowedCategories={field.entitylinkCategories ?? ['character']}
                relations={getTreeRelations(field)}
                characters={characters}
                locations={locations}
                organizations={organizations}
                items={items}
                loreEntries={loreEntries}
                onChange={(next) => onChange?.(next)}
            />
        </ViewShell>
    );
}

export function TemplateFieldView(props: ViewProps) {
    const viewProps: ViewProps = props;
    switch (props.field.type) {
        case 'text':
            return <FieldText {...viewProps} />;
        case 'textarea':
            return <FieldTextArea {...viewProps} />;
        case 'richtext':
            return <FieldRichText {...viewProps} />;
        case 'number':
            return <FieldNumber {...viewProps} />;
        case 'range':
            return <FieldRange {...viewProps} />;
        case 'select':
            return <FieldSelect {...viewProps} />;
        case 'multiselect':
            return <FieldMultiSelect {...viewProps} />;
        case 'checkbox':
            return <FieldCheckbox {...viewProps} />;
        case 'toggle':
            return <FieldToggle {...viewProps} />;
        case 'date':
            return <FieldDate {...viewProps} />;
        case 'color':
            return <FieldColor {...viewProps} />;
        case 'file':
            return <FieldFile {...viewProps} />;
        case 'portrait':
            return <FieldPortrait {...viewProps} />;
        case 'images':
            return <FieldImages {...viewProps} />;
        case 'entitylink':
            return <FieldEntityLink {...viewProps} />;
        case 'tree':
            return <FieldTree {...viewProps} />;
        default:
            return null;
    }
}

/* -------------------------------------------------------------------------- */
/*  Edit controls                                                             */
/* -------------------------------------------------------------------------- */

function FieldEditHeader({
    field,
    index,
    inherited,
    onRemove,
    commitField,
    dragHandleProps,
}: Pick<
    EditProps,
    | 'field'
    | 'index'
    | 'inherited'
    | 'onRemove'
    | 'commitField'
    | 'dragHandleProps'
>) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(field.label);

    const startEdit = () => {
        setDraft(field.label);
        setEditing(true);
    };

    const save = () => {
        commitField(index, { label: draft });
        setEditing(false);
    };

    const cancel = () => {
        setDraft(field.label);
        setEditing(false);
    };

    return (
        <div className={styles.fieldEditCard}>
            <div className={styles.editHeaderInfo}>
                <label
                    className={styles.enabledToggle}
                    title="Enable for this project"
                >
                    <input
                        type="checkbox"
                        checked={!field.disabled}
                        onChange={() =>
                            commitField(index, { disabled: !field.disabled })
                        }
                    />
                </label>
                {editing ? (
                    <>
                        <div className={styles.labelInputWrap}>
                            <input
                                autoFocus
                                type="text"
                                className={styles.labelInput}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') save();
                                    else if (e.key === 'Escape') cancel();
                                }}
                            />
                            <button
                                type="button"
                                className={styles.labelCancelBtn}
                                onClick={cancel}
                                title="Cancel"
                            >
                                <IconX size={14} />
                            </button>
                        </div>
                        <button
                            type="button"
                            className={styles.labelSaveBtn}
                            onClick={save}
                            title="Save label"
                        >
                            <IconCheck size={16} />
                        </button>
                    </>
                ) : (
                    <>
                        <span className={styles.fieldLabel}>
                            {field.label} ({field.type})
                        </span>
                        <button
                            type="button"
                            className={styles.labelEditBtn}
                            onClick={startEdit}
                            title="Rename field"
                        >
                            <IconPencil size={14} />
                        </button>
                    </>
                )}
                {inherited && (
                    <span className={styles.inheritedBadge}>INHERITED</span>
                )}
            </div>
            <button
                type="button"
                className={styles.deleteBtn}
                onClick={() => onRemove(index)}
                title="Remove field"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="22px"
                    height="22px"
                    viewBox="0 0 24 24"
                    fill="none"
                >
                    <path
                        d="M6 5H18M9 5V5C10.5769 3.16026 13.4231 3.16026 15 5V5M9 20H15C16.1046 20 17 19.1046 17 18V9C17 8.44772 16.5523 8 16 8H8C7.44772 8 7 8.44772 7 9V18C7 19.1046 7.89543 20 9 20Z"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </button>
            <button
                type="button"
                className={styles.dragBtn}
                title="Drag to reorder"
                {...(dragHandleProps ?? {})}
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="currentColor"
                    width="18px"
                    height="18px"
                    viewBox="0 0 24 24"
                >
                    <path d="M10,4A2,2,0,1,1,8,2,2,2,0,0,1,10,4ZM8,10a2,2,0,1,0,2,2A2,2,0,0,0,8,10Zm0,8a2,2,0,1,0,2,2A2,2,0,0,0,8,18ZM16,6a2,2,0,1,0-2-2A2,2,0,0,0,16,6Zm0,8a2,2,0,1,0-2-2A2,2,0,0,0,16,14Zm0,8a2,2,0,1,0-2-2A2,2,0,0,0,16,22Z" />
                </svg>
            </button>
        </div>
    );
}

function EditBase({
    field,
    index,
    commitField,
}: Pick<EditProps, 'field' | 'index' | 'commitField'>) {
    return (
        <>
            <div className={styles.editRow}>
                <label className={styles.requiredToggle}>
                    <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) =>
                            commitField(index, { required: e.target.checked })
                        }
                    />
                    Required
                </label>
            </div>
        </>
    );
}

// A skeleton stand-in for the field's real widget, rendered on edit cards so
// their measured height matches what the compendium tab shows for the same
// field. Without it a portrait/textarea/rich text card measures almost nothing
// in the editor, so rows collapse and the reader's taller widget overflows onto
// the fields below.
function FieldBodyPlaceholder({ type }: { type: FieldDefinition['type'] }) {
    switch (type) {
        case 'textarea':
            return (
                <div className={styles.placeholderTextArea}>
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className={styles.placeholderTextLine} />
                    ))}
                </div>
            );
        case 'richtext':
            return (
                <div className={styles.placeholderRichText}>
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className={styles.placeholderTextLine} />
                    ))}
                </div>
            );
        case 'portrait':
            return <div className={styles.placeholderPortrait} />;
        case 'images':
            return (
                <div className={styles.placeholderImages}>
                    <div className={styles.placeholderTile} />
                    <div className={styles.placeholderTile} />
                </div>
            );
        case 'toggle':
        case 'checkbox':
            return (
                <div className={styles.placeholderInput}>
                    <span className={styles.placeholderToggle} />
                    <span className={styles.placeholderBarShort} />
                </div>
            );
        case 'range':
            return (
                <div className={styles.placeholderInput}>
                    <span className={styles.placeholderBar} />
                </div>
            );
        case 'color':
            return (
                <div className={styles.placeholderInput}>
                    <span className={styles.placeholderSwatch} />
                    <span className={styles.placeholderBarShort} />
                </div>
            );
        case 'select':
        case 'multiselect':
        case 'entitylink':
            return (
                <div className={styles.placeholderInput}>
                    <span className={styles.placeholderBar} />
                </div>
            );
        case 'tree':
            return (
                <div className={styles.placeholderTree}>
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className={styles.placeholderTreeRow} />
                    ))}
                </div>
            );
        default:
            return (
                <div className={styles.placeholderInput}>
                    <span className={styles.placeholderBar} />
                </div>
            );
    }
}

function EditShell(props: EditProps & { children?: ReactNode }) {
    const {
        field,
        index,
        fields,
        inherited,
        commitField,
        onRemove,
        dragHandleProps,
        children,
    } = props;
    return (
        <div
            className={`${styles.tmplField} ${styles.tmplFieldEdit} ${styles.field}`}
        >
            <FieldEditHeader
                field={field}
                index={index}
                inherited={inherited}
                onRemove={onRemove}
                commitField={commitField}
                dragHandleProps={dragHandleProps}
            />
            <FieldBodyPlaceholder type={field.type} />
            <EditBase field={field} index={index} commitField={commitField} />
            {children}
            <VisibilityEditor
                fields={fields}
                currentIndex={index}
                value={field.visibleWhen}
                onChange={(v) => commitField(index, { visibleWhen: v })}
            />
        </div>
    );
}

function OptionsManager({
    field,
    index,
    editField,
    commitField,
    commitPending,
    commitOnEnter,
}: Pick<
    EditProps,
    | 'field'
    | 'index'
    | 'editField'
    | 'commitField'
    | 'commitPending'
    | 'commitOnEnter'
>) {
    const options = field.options ?? [];
    const [draft, setDraft] = useState('');

    const setOptions = (next: string[], commit: boolean) => {
        if (commit) commitField(index, { options: next });
        else editField(index, { options: next });
    };

    const add = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const value = draft.trim();
        if (!value) return;
        if (!options.includes(value)) setOptions([...options, value], true);
        setDraft('');
    };

    const rename = (i: number, value: string) => {
        const next = [...options];
        next[i] = value;
        setOptions(next, false);
    };

    const remove = (i: number) => {
        setOptions(
            options.filter((_, idx) => idx !== i),
            true
        );
    };

    return (
        <>
            <div className={styles.selectcont}>
                {options.length === 0 ? (
                    <div className={styles.multiselectInputPills} />
                ) : (
                    options.map((option, i) => (
                        <span key={i} className={styles.optionPill}>
                            {option}
                        </span>
                    ))
                )}
            </div>
            <div className={styles.options}>
                {options.map((option, i) => (
                    <div key={i} className={styles.option}>
                        <span className={styles.optToggle} />
                        <input
                            className={styles.optionInput}
                            value={option}
                            onChange={(e) => rename(i, e.target.value)}
                            onBlur={commitPending}
                            onKeyDown={commitOnEnter}
                        />
                        <button
                            type="button"
                            className={styles.delOptBtn}
                            onClick={() => remove(i)}
                            title="Delete option"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                width="18px"
                                height="18px"
                                viewBox="0 0 24 24"
                                fill="none"
                            >
                                <path
                                    d="M6 5H18M9 5V5C10.5769 3.16026 13.4231 3.16026 15 5V5M9 20H15C16.1046 20 17 19.1046 17 18V9C17 8.44772 16.5523 8 16 8H8C7.44772 8 7 8.44772 7 9V18C7 19.1046 7.89543 20 9 20Z"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </button>
                    </div>
                ))}
            </div>
            <div className={styles.addForm}>
                <form onSubmit={add}>
                    <input
                        type="text"
                        placeholder="add option and press enter or button"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                    />
                    <button type="submit" disabled={draft.trim() === ''}>
                        add
                    </button>
                </form>
            </div>
        </>
    );
}

function RangeConfig({
    field,
    index,
    editField,
    commitPending,
    commitOnEnter,
}: Pick<
    EditProps,
    'field' | 'index' | 'editField' | 'commitPending' | 'commitOnEnter'
>) {
    return (
        <div className={styles.editRow}>
            <input
                type="number"
                className={styles.textInput}
                placeholder="Min"
                value={field.rangeMin ?? 0}
                onChange={(e) =>
                    editField(index, { rangeMin: Number(e.target.value) })
                }
                onBlur={commitPending}
                onKeyDown={commitOnEnter}
            />
            <input
                type="number"
                className={styles.textInput}
                placeholder="Max"
                value={field.rangeMax ?? 100}
                onChange={(e) =>
                    editField(index, { rangeMax: Number(e.target.value) })
                }
                onBlur={commitPending}
                onKeyDown={commitOnEnter}
            />
            <input
                type="number"
                className={styles.textInput}
                placeholder="Step"
                value={field.rangeStep ?? 1}
                onChange={(e) =>
                    editField(index, { rangeStep: Number(e.target.value) })
                }
                onBlur={commitPending}
                onKeyDown={commitOnEnter}
            />
        </div>
    );
}

function CategoriesConfig({
    field,
    index,
    commitField,
}: Pick<EditProps, 'field' | 'index' | 'commitField'>) {
    const current = field.entitylinkCategories ?? ALL_CATEGORIES;
    const toggle = (cat: CompendiumCategory) => {
        const next = current.includes(cat)
            ? current.filter((c) => c !== cat)
            : [...current, cat];
        commitField(index, { entitylinkCategories: next });
    };
    return (
        <div className={styles.categoriesRow}>
            <span className={styles.configLabel}>Allowed categories:</span>
            <div className={styles.categoryList}>
                {ALL_CATEGORIES.map((cat) => (
                    <label key={cat} className={styles.categoryToggle}>
                        <input
                            type="checkbox"
                            checked={current.includes(cat)}
                            onChange={() => toggle(cat)}
                        />
                        {cat}
                    </label>
                ))}
            </div>
        </div>
    );
}

function TreeConfig(props: EditProps) {
    return (
        <>
            <CategoriesConfig
                field={props.field}
                index={props.index}
                commitField={props.commitField}
            />
            <TreeRelationsEditor
                relations={props.field.treeRelations || TREE_PRESETS.family}
                onChange={(relations) =>
                    props.commitField(props.index, { treeRelations: relations })
                }
            />
        </>
    );
}

function FieldTextEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldTextAreaEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldRichTextEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldNumberEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldDateEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldColorEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldCheckboxEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldToggleEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldFileEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldPortraitEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldImagesEdit(props: EditProps) {
    return <EditShell {...props} />;
}
function FieldSelectEdit(props: EditProps) {
    return (
        <EditShell {...props}>
            <OptionsManager {...props} />
        </EditShell>
    );
}
function FieldMultiSelectEdit(props: EditProps) {
    return (
        <EditShell {...props}>
            <OptionsManager {...props} />
        </EditShell>
    );
}
function FieldRangeEdit(props: EditProps) {
    return (
        <EditShell {...props}>
            <RangeConfig {...props} />
        </EditShell>
    );
}
function FieldEntityLinkEdit(props: EditProps) {
    return (
        <EditShell {...props}>
            <CategoriesConfig
                field={props.field}
                index={props.index}
                commitField={props.commitField}
            />
        </EditShell>
    );
}
function FieldTreeEdit(props: EditProps) {
    return (
        <EditShell {...props}>
            <TreeConfig {...props} />
        </EditShell>
    );
}

export function TemplateFieldEdit(props: EditProps) {
    const editProps: EditProps = props;
    switch (props.field.type) {
        case 'text':
            return <FieldTextEdit {...editProps} />;
        case 'textarea':
            return <FieldTextAreaEdit {...editProps} />;
        case 'richtext':
            return <FieldRichTextEdit {...editProps} />;
        case 'number':
            return <FieldNumberEdit {...editProps} />;
        case 'range':
            return <FieldRangeEdit {...editProps} />;
        case 'select':
            return <FieldSelectEdit {...editProps} />;
        case 'multiselect':
            return <FieldMultiSelectEdit {...editProps} />;
        case 'checkbox':
            return <FieldCheckboxEdit {...editProps} />;
        case 'toggle':
            return <FieldToggleEdit {...editProps} />;
        case 'date':
            return <FieldDateEdit {...editProps} />;
        case 'color':
            return <FieldColorEdit {...editProps} />;
        case 'file':
            return <FieldFileEdit {...editProps} />;
        case 'portrait':
            return <FieldPortraitEdit {...editProps} />;
        case 'images':
            return <FieldImagesEdit {...editProps} />;
        case 'entitylink':
            return <FieldEntityLinkEdit {...editProps} />;
        case 'tree':
            return <FieldTreeEdit {...editProps} />;
        default:
            return null;
    }
}

export default function TemplateField(props: TemplateFieldProps) {
    if (props.mode === 'edit') {
        return <TemplateFieldEdit {...props} />;
    }
    return <TemplateFieldView {...props} />;
}
