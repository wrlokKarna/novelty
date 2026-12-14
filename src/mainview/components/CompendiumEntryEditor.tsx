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
import type { StoryBeat } from '../../shared/types/project/manuscript';
import type {
    EntityTemplate,
    FieldDefinition,
    TemplateLayout,
} from '../../shared/types/project/templates';
import { BEAT_FIELD_TYPE_BY_CATEGORY } from '../templates/beatFieldTypes';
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
    beats?: StoryBeat[];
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
    beats,
}: CompendiumEntryEditorProps) {
    const templateData =
        ((entry as Record<string, unknown>).templateData as Record<
            string,
            unknown
        > | null) || {};
    const allFields: FieldDefinition[] = template?.customFields || [];
    const fields = allFields.filter((f) => isFieldVisible(f, templateData));
    const fieldTypeForCategory = BEAT_FIELD_TYPE_BY_CATEGORY[category];
    const visibleBeats = useMemo(
        () => beats?.filter((beat) => beat.fieldType === fieldTypeForCategory),
        [beats, fieldTypeForCategory]
    );
    function handleFieldUpdate(fieldName: string, value: unknown) {
        onUpdate('templateData', { ...templateData, [fieldName]: value });
    }

    const [entryLabel, setEntryLabel] = useState(entry.name);
    const TIMELINE_COUNT = 10;
    const [activeDateRadio, setActiveDateRadio] = useState(TIMELINE_COUNT - 1);
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

    useEffect(() => {
        setEntryLabel(entry.name);
    }, [entry?.id]);

    useEffect(() => {
        if (entryLabel !== entry.name) {
            onUpdate('name', entryLabel);
        }
    }, [entryLabel]);

    const handleKeyDown = (
        e: KeyboardEvent<HTMLButtonElement>,
        index: number
    ) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            const nextIndex = Math.min(index + 1, TIMELINE_COUNT - 1);
            setActiveDateRadio(nextIndex);
            buttonRefs.current[nextIndex]?.focus();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const prevIndex = Math.max(index - 1, 0);
            setActiveDateRadio(prevIndex);
            buttonRefs.current[prevIndex]?.focus();
        }
    };
    return (
        <div
            className={`${styles.compendiumEntryEditor} compendium-entry-editor`}
        >
            <div className="entry-header">
                {/*
                  <span className="entry-category-label">
                      {category.toUpperCase()}
                  </span>
                */}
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
                            templateData={templateData}
                            columns={columns}
                            layout={layout}
                            onUpdate={handleFieldUpdate}
                            entry={{ id: entry.id, name: entry.name }}
                            characters={characters}
                            locations={locations}
                            organizations={organizations}
                            items={items}
                            loreEntries={loreEntries}
                            beats={visibleBeats ?? []}
                        />
                    </div>
                </div>
            )}

            <div className={styles.entryTimeline}>
                <div className={styles.timelineBar}>
                    {Array.from({ length: TIMELINE_COUNT }).map((_, index) => (
                        <button
                            key={index}
                            ref={(el) => {
                                buttonRefs.current[index] = el;
                            }}
                            type="button"
                            aria-pressed={activeDateRadio === index}
                            className={`${styles.dateRadio} ${activeDateRadio === index ? styles.active : ''}`}
                            onClick={() => setActiveDateRadio(index)}
                            onKeyDown={(e) => handleKeyDown(e, index)}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
