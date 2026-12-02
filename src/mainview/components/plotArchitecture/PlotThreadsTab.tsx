import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import CustomSelect from '@/mainview/ui/primitives/CustomSelect';
import styles from '../PlotArchitectureView.module.css';
import BeatDescriptionMentionInput from './BeatDescriptionMentionInput';
import { usePlotArchitectureContext } from './usePlotArchitecture';

const THREAD_TYPE_OPTIONS = [
    { value: 'main', label: 'Main' },
    { value: 'subplot', label: 'Subplot' },
    { value: 'character-arc', label: 'Character Arc' },
    { value: 'mystery', label: 'Mystery' },
    { value: 'romance', label: 'Romance' },
    { value: 'thematic', label: 'Thematic' },
];

const THREAD_ORDER_STORAGE_KEY = 'novelty_plot_threads_creation_order_v1';

function readStoredThreadOrder(): string[] {
    try {
        const raw = window.localStorage.getItem(THREAD_ORDER_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === 'string')
            : [];
    } catch {
        return [];
    }
}

function writeStoredThreadOrder(ids: string[]) {
    try {
        window.localStorage.setItem(
            THREAD_ORDER_STORAGE_KEY,
            JSON.stringify(ids)
        );
    } catch {
        // Ignore storage quota / private mode errors
    }
}

function sortByCreationFallback(threads: any[]) {
    return [...threads].sort((a, b) => {
        const aTime = a.createdAt ?? a.created_at ?? a.order ?? a.sortOrder;
        const bTime = b.createdAt ?? b.created_at ?? b.order ?? b.sortOrder;
        if (typeof aTime === 'number' && typeof bTime === 'number') {
            return aTime - bTime;
        }
        if (typeof aTime === 'string' && typeof bTime === 'string') {
            return aTime.localeCompare(bTime);
        }
        return 0;
    });
}

function mergeCreationOrder(
    existingOrder: string[],
    incomingThreads: any[]
): string[] {
    const incomingIds = new Set(incomingThreads.map((t) => t.id));
    const kept = existingOrder.filter((id) => incomingIds.has(id));
    const keptSet = new Set(kept);

    const newlyAdded = sortByCreationFallback(
        incomingThreads.filter((t) => !keptSet.has(t.id))
    ).map((t) => t.id);

    return [...kept, ...newlyAdded];
}

function ThreadTitleInput({
    value,
    onCommit,
    className,
}: {
    value: string;
    onCommit: (nextValue: string) => void;
    className?: string;
}) {
    const [localValue, setLocalValue] = useState(value);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const selectionRef = useRef<{ start: number | null; end: number | null }>({
        start: null,
        end: null,
    });
    const isFocusedRef = useRef(false);

    useEffect(() => {
        if (!isFocusedRef.current && value !== localValue) {
            setLocalValue(value);
        }
    }, [value]);

    useLayoutEffect(() => {
        const el = inputRef.current;
        if (
            isFocusedRef.current &&
            el &&
            document.activeElement === el &&
            selectionRef.current.start !== null &&
            selectionRef.current.end !== null
        ) {
            el.setSelectionRange(
                selectionRef.current.start,
                selectionRef.current.end
            );
        }
    }, [localValue]);

    return (
        <input
            ref={inputRef}
            className={className}
            value={localValue}
            placeholder="Thread title..."
            onFocus={() => {
                isFocusedRef.current = true;
            }}
            onBlur={() => {
                isFocusedRef.current = false;
                selectionRef.current = { start: null, end: null };
                if (localValue !== value) {
                    onCommit(localValue);
                }
            }}
            onChange={(e) => {
                const nextVal = e.target.value;
                selectionRef.current = {
                    start: e.target.selectionStart,
                    end: e.target.selectionEnd,
                };
                setLocalValue(nextVal);
                onCommit(nextVal);
            }}
        />
    );
}

export function PlotThreadsTab() {
    const {
        plotThreads,
        chapters,
        storyBeats,
        effectiveCharacters,
        effectiveLocations,
        effectiveOrganizations,
        effectiveItems,
        effectiveLore,
        pendingEntities,
        knownCategoryMap,
        handleRegisterPending,
        handleRegisterKnownCategory,
        handleRemovePending,
        handleCreateAndOpenEntity,
        handleUpdateThread,
        handleDeleteThread,
        handleAddPlotThread,
        onNavigateChapter,
        onSelectCharacter,
        onSelectLocation,
        onSelectCategory,
        onSelectSidebarChapter,
        onSelectSidebarEntity,
    } = usePlotArchitectureContext();

    const [orderedIds, setOrderedIds] = useState<string[]>(() => {
        const stored = readStoredThreadOrder();
        const initial = mergeCreationOrder(stored, plotThreads);
        writeStoredThreadOrder(initial);
        return initial;
    });

    useEffect(() => {
        setOrderedIds((prev) => {
            const base = prev.length > 0 ? prev : readStoredThreadOrder();
            const next = mergeCreationOrder(base, plotThreads);
            if (
                next.length === prev.length &&
                next.every((id, idx) => id === prev[idx])
            ) {
                return prev;
            }
            writeStoredThreadOrder(next);
            return next;
        });
    }, [plotThreads]);

    const threadMap = new Map(plotThreads.map((t) => [t.id, t]));
    const orderedThreads = orderedIds
        .map((id) => threadMap.get(id))
        .filter((t): t is (typeof plotThreads)[number] => Boolean(t));

    const characterOptions = [
        { value: '', label: 'Select character...' },
        ...(effectiveCharacters || []).map((c: any) => ({
            value: c.id,
            label: c.name || 'Unnamed Character',
        })),
    ];

    return (
        <div className={styles['threads-list']}>
            {orderedThreads.length === 0 && (
                <div className={styles['empty-state']}>
                    No plot threads defined. Add threads to track subplots and
                    character arcs.
                </div>
            )}
            {orderedThreads.map((thread) => {
                const linkedBeats = storyBeats.filter((bt) =>
                    thread.linked_beats?.includes(bt.id)
                );

                return (
                    <div
                        key={thread.id}
                        className={styles['thread-card']}
                        style={{
                            borderLeftColor: thread.color,
                            overflow: 'visible',
                        }}
                    >
                        <div className={styles['thread-header']}>
                            <CustomSelect
                                value={thread.threadType}
                                options={THREAD_TYPE_OPTIONS}
                                onChange={(val) =>
                                    handleUpdateThread(
                                        thread.id,
                                        'threadType',
                                        val
                                    )
                                }
                                triggerClassName={styles['beat-type-select']}
                                title="Thread type"
                            />

                            <ThreadTitleInput
                                className={styles['thread-name-input']}
                                value={thread.name}
                                onCommit={(nextName) =>
                                    handleUpdateThread(
                                        thread.id,
                                        'name',
                                        nextName
                                    )
                                }
                            />

                            {thread.threadType === 'character-arc' && (
                                <CustomSelect
                                    value={thread.linkedCharacterId || ''}
                                    options={characterOptions}
                                    onChange={(val) =>
                                        handleUpdateThread(
                                            thread.id,
                                            'linkedCharacterId',
                                            val
                                        )
                                    }
                                    triggerClassName={
                                        styles['thread-char-select']
                                    }
                                    title="Linked character"
                                />
                            )}

                            <input
                                type="color"
                                value={thread.color}
                                onChange={(e) =>
                                    handleUpdateThread(
                                        thread.id,
                                        'color',
                                        e.target.value
                                    )
                                }
                                className={styles['thread-color-picker']}
                                title="Thread color"
                            />

                            <button
                                className={`${styles['icon-btn']} ${styles['icon-btn-sm']} ${styles['delete-beat-btn']}`}
                                onClick={() => {
                                    setOrderedIds((prev) => {
                                        const next = prev.filter(
                                            (id) => id !== thread.id
                                        );
                                        writeStoredThreadOrder(next);
                                        return next;
                                    });
                                    handleDeleteThread(thread.id);
                                }}
                                title="Delete thread"
                            >
                                <IconTrash size={14} />
                            </button>
                        </div>

                        <BeatDescriptionMentionInput
                            value={thread.description || ''}
                            onChange={(newVal) =>
                                handleUpdateThread(
                                    thread.id,
                                    'description',
                                    newVal
                                )
                            }
                            chapters={chapters}
                            characters={effectiveCharacters}
                            locations={effectiveLocations}
                            organizations={effectiveOrganizations}
                            items={effectiveItems}
                            lore={effectiveLore}
                            pendingEntities={pendingEntities}
                            knownCategoryMap={knownCategoryMap}
                            onRegisterPending={handleRegisterPending}
                            onRegisterKnownCategory={
                                handleRegisterKnownCategory
                            }
                            onRemovePending={handleRemovePending}
                            onCreateAndOpenEntity={handleCreateAndOpenEntity}
                            onNavigateChapter={onNavigateChapter}
                            onSelectCharacter={onSelectCharacter}
                            onSelectLocation={onSelectLocation}
                            onSelectCategory={onSelectCategory}
                            onSelectSidebarChapter={onSelectSidebarChapter}
                            onSelectSidebarEntity={onSelectSidebarEntity}
                            placeholder="Description... (Type @ to mention)"
                        />

                        {linkedBeats.length > 0 && (
                            <div className={styles['thread-linked-beats']}>
                                {linkedBeats.map((bt) => (
                                    <span
                                        key={bt.id}
                                        className={styles['thread-beat-pill']}
                                    >
                                        {bt.title}
                                    </span>
                                ))}
                            </div>
                        )}

                        <div className={styles['thread-chapters']}>
                            Chapters:{' '}
                            {
                                chapters.filter((c) =>
                                    c.content?.includes(thread.name)
                                ).length
                            }
                        </div>
                    </div>
                );
            })}
            <button
                className={styles['add-thread-btn']}
                onClick={handleAddPlotThread}
            >
                <IconPlus size={16} /> Add Plot Thread
            </button>
        </div>
    );
}
