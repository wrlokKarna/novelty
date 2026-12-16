import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
} from 'react';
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

    const [selectedDateIndex, setSelectedDateIndex] = useState(-1);

    useEffect(() => {
        // Default to latest date when dates change / entry changes.
        setSelectedDateIndex(
            timelineDates.length > 0 ? timelineDates.length - 1 : -1
        );
    }, [entry.id, timelineDates.length]);

    const clampedDateIndex =
        timelineDates.length === 0
            ? -1
            : Math.min(
                  Math.max(selectedDateIndex, 0),
                  timelineDates.length - 1
              );

    const selectedDate =
        clampedDateIndex >= 0 ? timelineDates[clampedDateIndex] : null;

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

    const eventFieldNames = useMemo(
        () => Array.from(new Set(entryEvents.map((e) => e.fieldName))),
        [entryEvents]
    );

    const allFields: FieldDefinition[] = template?.customFields || [];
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

    const selectDate = (index: number) => {
        if (timelineDates.length === 0) return;
        const next = Math.min(Math.max(index, 0), timelineDates.length - 1);
        setSelectedDateIndex(next);
        buttonRefs.current[next]?.scrollIntoView({
            block: 'nearest',
            inline: 'center',
        });
    };

    const selectDateRef = useRef(selectDate);
    selectDateRef.current = selectDate;
    const clampedDateIndexRef = useRef(clampedDateIndex);
    clampedDateIndexRef.current = clampedDateIndex;

    const handleKeyDown = (
        e: KeyboardEvent<HTMLButtonElement>,
        index: number
    ) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            selectDate(index + 1);
            buttonRefs.current[
                Math.min(index + 1, timelineDates.length - 1)
            ]?.focus();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            selectDate(index - 1);
            buttonRefs.current[Math.max(index - 1, 0)]?.focus();
        }
    };

    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;
        const onWheel = (e: globalThis.WheelEvent) => {
            if (timelineDates.length === 0) return;
            if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
            e.preventDefault();
            const dir = e.deltaY > 0 ? 1 : -1;
            selectDateRef.current(clampedDateIndexRef.current + dir);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [timelineDates.length]);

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
                    <button
                        type="button"
                        className={styles.timelineNav}
                        onClick={() => selectDate(clampedDateIndex - 1)}
                        disabled={
                            timelineDates.length === 0 || clampedDateIndex <= 0
                        }
                        aria-label="Previous date"
                        title="Previous date"
                    >
                        ◀
                    </button>

                    <div className={styles.timelineCenter}>
                        <div className={styles.timelineDateLabel}>
                            {selectedDate
                                ? formatDateLabel(selectedDate.timestamp)
                                : 'No dated events'}
                        </div>
                        <div ref={trackRef} className={styles.timelineBar}>
                            {timelineDates.length === 0 ? (
                                <span className={styles.timelineEmpty}>
                                    No beat events yet
                                </span>
                            ) : (
                                timelineDates.map((d, index) => (
                                    <button
                                        key={`${d.timestamp}-${d.dateOrder}-${index}`}
                                        ref={(el) => {
                                            buttonRefs.current[index] = el;
                                        }}
                                        type="button"
                                        aria-pressed={
                                            clampedDateIndex === index
                                        }
                                        className={`${styles.dateRadio} ${
                                            clampedDateIndex === index
                                                ? styles.active
                                                : ''
                                        }`}
                                        onClick={() => selectDate(index)}
                                        onKeyDown={(e) =>
                                            handleKeyDown(e, index)
                                        }
                                        title={formatDateLabel(d.timestamp)}
                                    >
                                        <span className={styles.dateDot} />
                                        <span className={styles.dateText}>
                                            {formatDateLabel(d.timestamp)}
                                        </span>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        className={styles.timelineNav}
                        onClick={() => selectDate(clampedDateIndex + 1)}
                        disabled={
                            timelineDates.length === 0 ||
                            clampedDateIndex >= timelineDates.length - 1
                        }
                        aria-label="Next date"
                        title="Next date"
                    >
                        ›
                    </button>
                </div>
            </div>
        </div>
    );
}
