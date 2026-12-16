import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
} from 'react';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import type { Item, Location } from '../../shared/types';
import type {
    Character,
    CompendiumCategory,
    LoreEntry,
    Organization,
} from '../../shared/types/project/compendium';
import type { StoryBeatEvent } from '../../shared/types/project/manuscript';
import type {
    EntityTemplate,
    FieldDefinition,
    TemplateLayout,
} from '../../shared/types/project/templates';
import { isFieldVisible } from '../templates/fieldVisibility';
import styles from './CompendiumEntryEditor.module.css';
import TemplateTab from './template/TemplateTab';

interface CompendiumEntryEditorProps {
    entry: Character | Location | Organization | Item | LoreEntry;
    category: CompendiumCategory;
    template?: EntityTemplate | null;
    columns?: number;
    layout?: TemplateLayout | null;
    onUpdate: (field: string, value: unknown) => void;
    onEditTemplate?: () => void;
    characters?: Character[];
    locations?: Location[];
    organizations?: Organization[];
    items?: Item[];
    loreEntries?: LoreEntry[];
    beatEvents?: StoryBeatEvent[];
}

function formatDateLabel(ts: string) {
    if (!ts) return 'Unknown date';
    const d = new Date(`${ts}T00:00:00`);
    if (Number.isNaN(d.getTime())) return ts;
    return d.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

function hasFieldValue(value: unknown) {
    if (value == null) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') {
        return Object.keys(value as Record<string, unknown>).length > 0;
    }
    return true;
}

export default function CompendiumEntryEditor({
    entry,
    category,
    template,
    columns,
    layout,
    onUpdate,
    onEditTemplate,
    characters,
    locations,
    organizations,
    items,
    loreEntries,
    beatEvents = [],
}: CompendiumEntryEditorProps) {
    const baseTemplateData =
        ((entry as Record<string, unknown>).templateData as Record<
            string,
            unknown
        > | null) || {};

    const toTime = (v: unknown) => {
        if (v instanceof Date) return v.getTime();
        if (typeof v === 'number') return v;
        if (typeof v === 'string') {
            const t = new Date(v).getTime();
            return Number.isNaN(t) ? 0 : t;
        }
        return 0;
    };

    const entryEvents = useMemo(
        () =>
            beatEvents
                .filter(
                    (e) => e.category === category && e.entryId === entry.id
                )
                .slice()
                .sort(
                    (a, b) =>
                        (a.dateOrder ?? 0) - (b.dateOrder ?? 0) ||
                        (a.timestamp || '').localeCompare(b.timestamp || '') ||
                        toTime(a.createdAt) - toTime(b.createdAt)
                ),
        [beatEvents, category, entry.id]
    );

    const timelineDates = useMemo(() => {
        const seen = new Set<string>();
        const out: { timestamp: string; dateOrder: number }[] = [];
        for (const ev of entryEvents) {
            const key = ev.timestamp || `order:${ev.dateOrder}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ timestamp: ev.timestamp, dateOrder: ev.dateOrder ?? 0 });
        }
        return out;
    }, [entryEvents]);

    const eventFieldNames = useMemo(
        () => Array.from(new Set(entryEvents.map((e) => e.fieldName))),
        [entryEvents]
    );

    type TimelineSlot = {
        kind: 'undefined' | 'date';
        label: string;
        timestamp?: string;
        dateOrder?: number;
    };

    const allFields: FieldDefinition[] = template?.customFields || [];
    const trackedFieldNames =
        eventFieldNames.length > 0
            ? eventFieldNames
            : allFields.map((f) => f.name);
    const hasBaseData = trackedFieldNames.some((name) =>
        hasFieldValue(baseTemplateData[name])
    );

    const timelineSlots = useMemo<TimelineSlot[]>(
        () => [
            { kind: 'undefined', label: 'Undefined' },
            ...timelineDates.map((d) => ({
                kind: 'date' as const,
                label: formatDateLabel(d.timestamp),
                timestamp: d.timestamp,
                dateOrder: d.dateOrder,
            })),
            { kind: 'undefined', label: 'Undefined' },
        ],
        [timelineDates]
    );

    const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);

    useEffect(() => {
        // Default to the latest dated event, or the base state when there are none.
        setSelectedSlotIndex(
            timelineDates.length > 0 ? timelineDates.length : 0
        );
    }, [entry.id, timelineDates.length]);

    const clampedSlotIndex = Math.min(
        Math.max(selectedSlotIndex, 0),
        timelineSlots.length - 1
    );

    const selectedSlot = timelineSlots[clampedSlotIndex] || null;
    const selectedDate =
        selectedSlot?.kind === 'date'
            ? {
                  timestamp: selectedSlot.timestamp || '',
                  dateOrder: selectedSlot.dateOrder ?? 0,
              }
            : null;

    const resolvedTemplateData = useMemo(() => {
        if (!selectedDate) return baseTemplateData;
        const resolved: Record<string, unknown> = { ...baseTemplateData };
        for (const ev of entryEvents) {
            const evOrder = ev.dateOrder ?? 0;
            const selOrder = selectedDate.dateOrder ?? 0;
            const isOnOrBefore =
                evOrder < selOrder ||
                (evOrder === selOrder &&
                    ev.timestamp <= selectedDate.timestamp);
            if (isOnOrBefore) {
                resolved[ev.fieldName] = ev.value;
            }
        }
        return resolved;
    }, [baseTemplateData, entryEvents, selectedDate]);
    const fields = allFields.filter((f) =>
        isFieldVisible(f, resolvedTemplateData)
    );

    function handleFieldUpdate(fieldName: string, value: unknown) {
        // Edits update the base compendium value (not historical event records).
        onUpdate('templateData', { ...baseTemplateData, [fieldName]: value });
    }

    const [entryLabel, setEntryLabel] = useState(entry.name);
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const trackRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setEntryLabel(entry.name);
    }, [entry?.id]);

    useEffect(() => {
        if (entryLabel !== entry.name) {
            onUpdate('name', entryLabel);
        }
    }, [entryLabel]);

    const selectSlot = (index: number) => {
        if (timelineSlots.length === 0) return;
        const next = Math.min(Math.max(index, 0), timelineSlots.length - 1);
        setSelectedSlotIndex(next);
        buttonRefs.current[next]?.scrollIntoView({
            block: 'nearest',
            inline: 'center',
        });
    };

    const selectSlotRef = useRef(selectSlot);
    selectSlotRef.current = selectSlot;
    const clampedSlotIndexRef = useRef(clampedSlotIndex);
    clampedSlotIndexRef.current = clampedSlotIndex;

    const handleKeyDown = (
        e: KeyboardEvent<HTMLButtonElement>,
        index: number
    ) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            const next = Math.min(index + 1, timelineSlots.length - 1);
            selectSlot(next);
            buttonRefs.current[next]?.focus();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const next = Math.max(index - 1, 0);
            selectSlot(next);
            buttonRefs.current[next]?.focus();
        }
    };

    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;
        const onWheel = (e: globalThis.WheelEvent) => {
            if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
            e.preventDefault();
            const dir = e.deltaY > 0 ? 1 : -1;
            selectSlotRef.current(clampedSlotIndexRef.current + dir);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [timelineSlots.length]);

    return (
        <div
            className={`${styles.compendiumEntryEditor} compendium-entry-editor`}
        >
            <div className="entry-header">
                <input
                    type="text"
                    className="entry-name-input"
                    value={entryLabel}
                    onChange={(e) => setEntryLabel(e.target.value)}
                    placeholder="Untitled Entry"
                />
            </div>

            {fields.length === 0 ? (
                <div className="no-template-prompt">
                    <p>No template configured for {category}s.</p>
                    <p>
                        Create a template to define what fields this entry has.
                    </p>
                    {onEditTemplate && (
                        <button className="btn" onClick={onEditTemplate}>
                            Create Template
                        </button>
                    )}
                </div>
            ) : (
                <div className="entry-content-grid">
                    <div className="entry-fields-column">
                        <TemplateTab
                            tmplFields={fields}
                            templateData={resolvedTemplateData}
                            columns={columns}
                            layout={layout}
                            onUpdate={handleFieldUpdate}
                            entry={{ id: entry.id, name: entry.name }}
                            characters={characters}
                            locations={locations}
                            organizations={organizations}
                            items={items}
                            loreEntries={loreEntries}
                            eventFieldNames={eventFieldNames}
                        />
                    </div>
                </div>
            )}

            <div className={styles.entryTimeline}>
                <div className={styles.timelineWrap}>
                    <div className={styles.timelineDateLabel}>
                        {selectedSlot?.kind === 'date'
                            ? formatDateLabel(selectedSlot.timestamp || '')
                            : 'Undefined — base/current value'}
                    </div>
                    <div className={styles.timelineControls}>
                        <button
                            type="button"
                            className={styles.timelineNav}
                            onClick={() => selectSlot(clampedSlotIndex - 1)}
                            disabled={clampedSlotIndex <= 0}
                            aria-label="Previous date"
                            title="Previous date"
                        >
                            <IconChevronLeft size={16} />
                        </button>

                        <div ref={trackRef} className={styles.timelineBar}>
                            {timelineSlots.map((slot, index) => (
                                <button
                                    key={`${slot.kind}-${slot.timestamp ?? index}-${index}`}
                                    ref={(el) => {
                                        buttonRefs.current[index] = el;
                                    }}
                                    type="button"
                                    aria-pressed={clampedSlotIndex === index}
                                    className={`${styles.dateRadio} ${
                                        slot.kind === 'undefined'
                                            ? styles.undefinedRadio
                                            : ''
                                    } ${
                                        clampedSlotIndex === index
                                            ? styles.active
                                            : ''
                                    }`}
                                    onClick={() => selectSlot(index)}
                                    onKeyDown={(e) => handleKeyDown(e, index)}
                                    title={
                                        slot.kind === 'undefined'
                                            ? 'Undefined — base/current value'
                                            : formatDateLabel(
                                                  slot.timestamp || ''
                                              )
                                    }
                                >
                                    <span
                                        className={`${styles.dateDot} ${
                                            slot.kind === 'undefined' &&
                                            !hasBaseData
                                                ? styles.emptyDot
                                                : ''
                                        }`}
                                    />
                                    <span className={styles.dateText}>
                                        {slot.label}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            className={styles.timelineNav}
                            onClick={() => selectSlot(clampedSlotIndex + 1)}
                            disabled={
                                clampedSlotIndex >= timelineSlots.length - 1
                            }
                            aria-label="Next date"
                            title="Next date"
                        >
                            <IconChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
