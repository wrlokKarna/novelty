import {
    Fragment,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { DataSet } from 'vis-data';
import { Timeline } from 'vis-timeline';
import 'vis-timeline/styles/vis-timeline-graph2d.css';
import OldTimeLine from '@/mainview/components/timeline/OldTimeLine';
import TimelineBottomDock, {
    getCheckedSectionKeys,
} from '@/mainview/ui/comps/TimelineBottomDock';
import {
    BASE_ORDER_MS,
    BUFFER_SIZE,
    COLUMN_WIDTH,
    DAY_MS,
    ENTITY_SECTIONS,
    EVENT_COLORS,
    EVENT_LABELS,
    ROW_HEIGHT,
} from '@/shared/constants/template';
import type { ManuscriptDataType } from '@/shared/types/project/manuscript';
import type { FileTab } from '@/shared/types/project/templates';
import type {
    TimelineDataItem,
    timelineFilterBtn,
    TimelineItemDraft,
    TimelineLane,
} from '@/shared/types/timeline';
import type {
    CompendiumCategory,
    CompendiumDataType,
} from '../../../shared/types/project/compendium';
import type { StoryBeat } from '../../../shared/types/project/manuscript';
import TimelineItemEditor from '../../components/TimelineItemEditor';
import TimelineItemPanel from '../../components/TimelineItemPanel';
import { beatsDb } from '../../services/db';
import { BEAT_FIELD_TYPE_BY_CATEGORY } from '../../templates/beatFieldTypes';
import Dialog from '../Dialog';
import styles from './TimelineDialog.module.css';

function dateFromOrder(order: number): Date {
    const base = new Date('2000-01-01T00:00:00Z');
    base.setUTCDate(base.getUTCDate() + order);
    return base;
}

function periodLabelForOrder(order: number): string {
    const d = dateFromOrder(order);
    return d.toISOString().slice(0, 10);
}

interface TimelineDialogProps {
    open: boolean;
    onClose: () => void;
    projectId: string;

    tabs: FileTab[];
    onOpenEntity: (id: string, type: CompendiumCategory) => void;
    onOpenChapter: (chapterId: string) => void;
    manuscriptData: ManuscriptDataType;
    compendiumData: CompendiumDataType;
}

export default function TimelineDialog({
    open,
    onClose,
    projectId,
    tabs,
    onOpenEntity,
    onOpenChapter,
    manuscriptData,
    compendiumData,
}: TimelineDialogProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const timelineRef = useRef<Timeline | null>(null);
    const itemsRef = useRef<DataSet<any> | null>(null);
    const groupsRef = useRef<DataSet<any> | null>(null);

    const [items, setItems] = useState<StoryBeat[]>([]);
    const [selectedItem, setSelectedItem] = useState<StoryBeat | null>(null);
    const [showItemEditor, setShowItemEditor] = useState(false);
    const [editingItem, setEditingItem] = useState<StoryBeat | null>(null);
    const [loading, setLoading] = useState(false);
    const initializedRef = useRef(false);

    const entityOptions = [
        ...compendiumData.characters.map((c) => ({
            id: c.id,
            name: c.name,
            type: 'character' as CompendiumCategory,
        })),
        ...compendiumData.organizations.map((o) => ({
            id: o.id,
            name: o.name,
            type: 'organization' as CompendiumCategory,
        })),
    ];

    const chapterOptions = manuscriptData.chapters.map((c) => ({
        id: c.id,
        title: c.title,
    }));

    function buildTimeline() {
        if (!containerRef.current) return;
        if (timelineRef.current) {
            timelineRef.current.destroy();
            timelineRef.current = null;
        }

        const groupsData: any[] = [
            {
                id: 'novel',
                content: 'Novel Timeline',
                className: 'group-novel',
            },
            {
                id: 'milestones',
                content: 'Milestones',
                className: 'group-milestones',
            },
        ];

        for (const ch of compendiumData.characters) {
            groupsData.push({
                id: `char-${ch.id}`,
                content: ch.name,
                className: 'group-character',
            });
        }

        for (const org of compendiumData.organizations) {
            groupsData.push({
                id: `org-${org.id}`,
                content: org.name,
                className: 'group-organization',
            });
        }

        const itemsData: any[] = items.map((ev) => {
            const color = EVENT_COLORS[ev.eventType] || EVENT_COLORS.milestone;
            let groupId: string;
            if (ev.eventType === 'chapter') {
                groupId = 'novel';
            } else if (ev.entityType === 'character' && ev.entityId) {
                groupId = `char-${ev.entityId}`;
            } else if (ev.entityType === 'organization' && ev.entityId) {
                groupId = `org-${ev.entityId}`;
            } else {
                groupId = 'milestones';
            }

            const isRange =
                ev.endDateOrder !== null && ev.endDateOrder !== undefined;
            return {
                id: ev.id,
                content: ev.title,
                start: dateFromOrder(ev.dateOrder),
                end: isRange
                    ? dateFromOrder(ev.endDateOrder as number)
                    : undefined,
                group: groupId,
                type: isRange ? ('range' as const) : ('box' as const),
                className: `event-${ev.eventType}`,
                style: `background: ${color}; border-color: ${color}; color: #fff;`,
                title: `${ev.title}${ev.inStoryDate ? ` (${ev.inStoryDate})` : ''}${ev.endInStoryDate ? ` - ${ev.endInStoryDate}` : ''}`,
            };
        });

        const visItems = new DataSet(itemsData);
        const groups = new DataSet(groupsData);
        itemsRef.current = visItems;
        groupsRef.current = groups;

        function formatLabel(d: any): string {
            try {
                const ms =
                    typeof d === 'number'
                        ? d
                        : (d?.valueOf?.() ?? d?.getTime?.() ?? 0);
                const base = new Date('2000-01-01').getTime();
                const diff = Math.round((ms - base) / 86400000);
                return `#${diff}`;
            } catch {
                return '';
            }
        }

        const options = {
            groupOrder: 'content',
            editable: false,
            selectable: true,
            multiselect: false,
            zoomable: true,
            moveable: true,
            stack: true,
            maxHeight: '100%',
            width: '100%',
            format: {
                majorLabels: (d: any) => formatLabel(d),
                minorLabels: () => '',
            },
        };

        const timeline = new Timeline(
            containerRef.current,
            visItems,
            groups,
            options as any
        );
        timelineRef.current = timeline;

        timeline.on('select', (props: any) => {
            if (props.items && props.items.length > 0) {
                const ev = items.find((e) => e.id === props.items[0]);
                setSelectedItem(ev || null);
            } else {
                setSelectedItem(null);
            }
        });

        timeline.on('doubleClick', (props: any) => {
            if (props.item) {
                const ev = items.find((e) => e.id === props.item);
                if (ev) {
                    setEditingItem(ev);
                    setShowItemEditor(true);
                }
            }
        });
    }

    const loadItems = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const data = await beatsDb.list(projectId);
            setItems(data || []);
        } catch (e) {
            console.error('Failed to load timeline items:', e);
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        if (open) {
            initializedRef.current = false;
            loadItems();
        }
    }, [open, loadItems]);

    // Keep timeline grid in sync when beats/items are edited in other tabs/views.
    useEffect(() => {
        if (!open) return;
        loadItems();
    }, [open, manuscriptData.storyBeats, loadItems]);

    useEffect(() => {
        if (!open || !containerRef.current) return;
        buildTimeline();
        return () => {
            if (timelineRef.current) {
                timelineRef.current.destroy();
                timelineRef.current = null;
            }
        };
    }, [open, items, compendiumData.characters, compendiumData.organizations]);

    async function handleAutoGenerate(): Promise<number | null> {
        if (!projectId) return null;
        try {
            const created = await beatsDb.autoGenerate(projectId);
            await loadItems();
            return created;
        } catch (e) {
            console.error('Failed to auto-generate items:', e);
            return null;
        }
    }

    function handleAddItem() {
        setEditingItem(null);
        setShowItemEditor(true);
    }

    function handleEditItem(ev: StoryBeat) {
        setEditingItem(ev);
        setShowItemEditor(true);
    }

    const persistStoryBeat = useCallback(
        async (
            data: Partial<StoryBeat>,
            id?: string
        ): Promise<StoryBeat | undefined> => {
            try {
                const saved = id
                    ? await beatsDb.update(id, data as any)
                    : await beatsDb.create({
                          id: crypto.randomUUID(),
                          projectId,
                          title: data.title || 'Untitled Event',
                          description: data.description || null,
                          inStoryDate: data.inStoryDate || null,
                          dateOrder: data.dateOrder ?? 0,
                          endInStoryDate: data.endInStoryDate || null,
                          endDateOrder: data.endDateOrder ?? null,
                          entityType: data.entityType || null,
                          entityId: data.entityId || null,
                          eventType: data.eventType || 'milestone',
                          fieldType: data.fieldType ?? null,
                          chapterId: data.chapterId || null,
                          beatType: (data.beatType as any) || 'custom',
                          orderIndex: (data.orderIndex as any) ?? 0,
                          metadata: null,
                          isMultiUse: data.isMultiUse ?? false,
                      });
                await loadItems();
                return saved;
            } catch (e) {
                console.error('Failed to save event:', e);
                return undefined;
            }
        },
        [projectId, loadItems]
    );

    async function handleSaveItem(data: Partial<StoryBeat>) {
        await persistStoryBeat(data, editingItem?.id);
    }

    const deleteStoryBeat = useCallback(
        async (id: string) => {
            try {
                await beatsDb.remove(id);
                await loadItems();
            } catch (e) {
                console.error('Failed to delete event:', e);
            }
        },
        [loadItems]
    );

    async function handleDeleteItem() {
        if (!selectedItem) return;
        await deleteStoryBeat(selectedItem.id);
        setSelectedItem(null);
    }

    function openEntityForItem(ev: StoryBeat) {
        if (ev.entityType && ev.entityId) {
            onOpenEntity(ev.entityId, ev.entityType as CompendiumCategory);
            onClose();
        }
    }

    function openChapterForItem(ev: StoryBeat) {
        if (ev.chapterId) {
            onOpenChapter(ev.chapterId);
            onClose();
        }
    }

    function handleOpenEntity() {
        if (selectedItem) openEntityForItem(selectedItem);
    }

    const itemTypeColor = (type: string) =>
        EVENT_COLORS[type] || EVENT_COLORS.milestone;

    const [overhaulToggle, SetOverhaulToggle] = useState(true);

    const categoryData = useMemo<Record<string, TimelineDataItem[]>>(
        () => ({
            chapters: manuscriptData.chapters.map((c) => ({
                id: c.id,
                label: c.title,
            })),
            acts: manuscriptData.storyActs.map((a) => ({
                id: a.id,
                label: a.title,
            })),
            'plot threads': manuscriptData.plotThreads.map((p) => ({
                id: p.id,
                label: p.name,
            })),
            'story beats': manuscriptData.storyBeats
                .filter((b) => b.eventType === 'story_beat' || !!b.beatType)
                .map((b) => ({
                    id: b.id,
                    label: b.title,
                })),
            character: compendiumData.characters.map((c) => ({
                id: c.id,
                label: c.name,
            })),
            location: compendiumData.locations.map((l) => ({
                id: l.id,
                label: l.name,
            })),
            organization: compendiumData.organizations.map((o) => ({
                id: o.id,
                label: o.name,
            })),
            item: compendiumData.items.map((i) => ({
                id: i.id,
                label: i.name,
            })),
            lore: compendiumData.loreEntries.map((l) => ({
                id: l.id,
                label: l.name,
            })),
        }),
        [manuscriptData, compendiumData]
    );

    return (
        <>
            <Dialog open={open} onClose={onClose} title="Timeline" large={true}>
                <>
                    {!overhaulToggle && (
                        <OldTimeLine
                            loading={loading}
                            items={items}
                            handleAddItem={handleAddItem}
                            handleEditItem={handleEditItem}
                            handleDeleteItem={handleDeleteItem}
                            handleAutoGenerate={handleAutoGenerate}
                            overhaulToggle={overhaulToggle}
                            SetOverhaulToggle={SetOverhaulToggle}
                            containerRef={containerRef}
                            handleOpenEntity={handleOpenEntity}
                            selectedItem={selectedItem}
                            itemTypeColor={itemTypeColor}
                        />
                    )}
                    {overhaulToggle && (
                        <NewTimeline
                            projectId={projectId}
                            tabs={tabs}
                            categoryData={categoryData}
                            items={items}
                            entityOptions={entityOptions}
                            chapterOptions={chapterOptions}
                            onSwitchLayout={() =>
                                SetOverhaulToggle(!overhaulToggle)
                            }
                            onAutoDetect={handleAutoGenerate}
                            onSaveItem={persistStoryBeat}
                            onDeleteItem={deleteStoryBeat}
                            onOpenEntityForItem={openEntityForItem}
                            onOpenChapterForItem={openChapterForItem}
                        />
                    )}
                </>
            </Dialog>

            <TimelineItemEditor
                open={showItemEditor}
                onClose={() => {
                    setShowItemEditor(false);
                    setEditingItem(null);
                }}
                onSave={handleSaveItem}
                event={editingItem}
                entityOptions={entityOptions}
                chapterOptions={chapterOptions}
            />
        </>
    );
}

export type TimeGranularity = 'year' | 'month' | 'week' | 'day';

interface ColumnPeriod {
    key: string;
    label: string;
    subLabel?: string;
    startDate: Date;
    endDate: Date;
}

// ----------------- DATE UTILITIES -----------------

function addUnits(
    date: Date,
    granularity: TimeGranularity,
    count: number
): Date {
    const d = new Date(date);
    switch (granularity) {
        case 'year':
            d.setFullYear(d.getFullYear() + count);
            break;
        case 'month':
            d.setMonth(d.getMonth() + count);
            break;
        case 'week':
            d.setDate(d.getDate() + count * 7);
            break;
        case 'day':
            d.setDate(d.getDate() + count);
            break;
    }
    return d;
}

function startOfUnit(date: Date, granularity: TimeGranularity): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    switch (granularity) {
        case 'year':
            d.setMonth(0, 1);
            break;
        case 'month':
            d.setDate(1);
            break;
        case 'week': {
            const day = d.getDay();
            const diff = d.getDate() - day + (day === 0 ? -6 : 1);
            d.setDate(diff);
            break;
        }
        case 'day':
            break;
    }
    return d;
}

function createPeriod(
    startDate: Date,
    granularity: TimeGranularity
): ColumnPeriod {
    const start = startOfUnit(startDate, granularity);
    const end = addUnits(start, granularity, 1);

    let label = '';
    let subLabel: string | undefined = undefined;

    switch (granularity) {
        case 'year':
            label = `${start.getFullYear()}`;
            break;
        case 'month':
            label = start.toLocaleString('default', { month: 'short' });
            subLabel = `${start.getFullYear()}`;
            break;
        case 'week': {
            const firstJan = new Date(start.getFullYear(), 0, 1);
            const weekNum = Math.ceil(
                ((start.getTime() - firstJan.getTime()) / 86400000 +
                    firstJan.getDay() +
                    1) /
                    7
            );
            label = `W${weekNum}`;
            subLabel = start.toLocaleString('default', {
                month: 'short',
                day: 'numeric',
            });
            break;
        }
        case 'day':
            label = `${start.getDate()}`;
            subLabel = start.toLocaleString('default', { weekday: 'short' });
            break;
    }

    return {
        key: `${granularity}-${start.toISOString()}`,
        label,
        subLabel,
        startDate: start,
        endDate: end,
    };
}

// Converts a date period into a [startOrder, endOrder) range of dateOrder days.
function periodOrderRange(period: ColumnPeriod): {
    startOrder: number;
    endOrder: number;
} {
    const start = period.startDate;
    const end = period.endDate;
    const startOrder = Math.round(
        (Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) -
            BASE_ORDER_MS) /
            DAY_MS
    );
    const endOrder = Math.round(
        (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
            BASE_ORDER_MS) /
            DAY_MS
    );
    return { startOrder, endOrder };
}

// When empty columns are hidden the timeline becomes a compact, event-only
// axis. The scope keeps zooming intuitive: a year shows every event year,
// zooming into a year shows only that year's event months, and so on.
function compactScopeRange(
    granularity: TimeGranularity,
    anchor: Date
): { start: Date; end: Date } | null {
    const anchorStart = startOfUnit(anchor, granularity);

    switch (granularity) {
        case 'year':
            return null;
        case 'month': {
            const start = new Date(anchorStart.getFullYear(), 0, 1);
            const end = new Date(anchorStart.getFullYear() + 1, 0, 1);
            return { start, end };
        }
        case 'week': {
            const start = new Date(
                anchorStart.getFullYear(),
                anchorStart.getMonth(),
                1
            );
            const end = new Date(
                anchorStart.getFullYear(),
                anchorStart.getMonth() + 1,
                1
            );
            return { start, end };
        }
        case 'day': {
            const start = startOfUnit(anchorStart, 'week');
            const end = addUnits(start, 'week', 1);
            return { start, end };
        }
    }
}

// ---- TIMELINE UI PERSISTENCE ----

const TIMELINE_PREFS_VERSION = 1;

function timelineStorageKey(projectId: string) {
    return `novelty:timeline:${projectId}`;
}

function defaultTimelineFilters(): timelineFilterBtn[] {
    return [
        { cat: 'opened tabs', hasitem: true, checked: false },
        {
            cat: 'manuscript',
            checked: false,
            hasitem: false,
            subCat: [
                { key: 'chapters', hasitem: true, checked: false },
                { key: 'acts', hasitem: true, checked: false },
                { key: 'plot threads', hasitem: true, checked: false },
                { key: 'story beats', hasitem: true, checked: false },
            ],
        },
        {
            cat: 'compendium',
            checked: false,
            hasitem: false,
            subCat: [
                { key: 'character', hasitem: true, checked: false },
                { key: 'location', hasitem: true, checked: false },
                { key: 'organization', hasitem: true, checked: false },
                { key: 'item', hasitem: true, checked: false },
                { key: 'lore', hasitem: true, checked: false },
            ],
        },
    ];
}

// Merge stored filters into the current defaults so new categories still
// appear while checked (nodeIndicator) state is preserved.
function mergeStoredFilters(stored: unknown): timelineFilterBtn[] {
    const base = defaultTimelineFilters();
    if (!Array.isArray(stored)) return base;

    return base.map((cat) => {
        const savedCat = stored.find((item) => item && item.cat === cat.cat) as
            timelineFilterBtn | undefined;
        return {
            ...cat,
            checked:
                typeof savedCat?.checked === 'boolean'
                    ? savedCat.checked
                    : cat.checked,
            subCat: cat.subCat?.map((sub) => {
                const savedSub = savedCat?.subCat?.find(
                    (item) => item.key === sub.key
                );
                return {
                    ...sub,
                    checked:
                        typeof savedSub?.checked === 'boolean'
                            ? savedSub.checked
                            : sub.checked,
                };
            }),
        };
    });
}

function isTimelineItemDraft(value: unknown): value is TimelineItemDraft {
    if (!value || typeof value !== 'object') return false;
    const draft = value as Partial<TimelineItemDraft>;
    return typeof draft.id === 'string' && typeof draft.title === 'string';
}

function normalizeTimelineItemDraft(
    draft: TimelineItemDraft
): TimelineItemDraft {
    return {
        ...createItemDraft(),
        ...draft,
        isMultiUse: draft.isMultiUse ?? false,
    };
}

type TimelinePrefs = {
    openTabsChecked: boolean;
    timelineFilters: timelineFilterBtn[];
    selectedItems: string[];
    drafts: TimelineItemDraft[];
};

function loadTimelinePrefs(projectId: string): TimelinePrefs {
    const fallback = (): TimelinePrefs => ({
        openTabsChecked: false,
        timelineFilters: defaultTimelineFilters(),
        selectedItems: [],
        drafts: [],
    });

    try {
        const raw = localStorage.getItem(timelineStorageKey(projectId));
        if (!raw) return fallback();
        const parsed = JSON.parse(raw);
        return {
            openTabsChecked: parsed?.openTabsChecked === true,
            timelineFilters: mergeStoredFilters(parsed?.timelineFilters),
            selectedItems: Array.isArray(parsed?.selectedItems)
                ? parsed.selectedItems.filter(
                      (key: unknown): key is string => typeof key === 'string'
                  )
                : [],
            drafts: Array.isArray(parsed?.drafts)
                ? parsed.drafts
                      .filter(isTimelineItemDraft)
                      .map(normalizeTimelineItemDraft)
                : [],
        };
    } catch {
        return fallback();
    }
}

function createItemDraft(): TimelineItemDraft {
    return {
        id: crypto.randomUUID(),
        title: 'Untitled Beat',
        description: null,
        inStoryDate: null,
        dateOrder: 0,
        endInStoryDate: null,
        endDateOrder: null,
        eventType: 'story_beat',
        fieldType: null,
        entityType: null,
        entityId: null,
        chapterId: null,
        beatType: 'custom',
        isMultiUse: false,
    };
}

function draftToPartial(draft: TimelineItemDraft): Partial<StoryBeat> {
    return {
        title: draft.title,
        description: draft.description,
        inStoryDate: draft.inStoryDate,
        dateOrder: draft.dateOrder,
        endInStoryDate: (draft as any).endInStoryDate ?? null,
        endDateOrder: (draft as any).endDateOrder ?? null,
        eventType: draft.eventType,
        fieldType: draft.fieldType,
        entityType: draft.entityType,
        entityId: draft.entityId,
        chapterId: draft.chapterId,
        beatType: ((draft as any).beatType as any) ?? 'custom',
        isMultiUse: draft.isMultiUse ?? false,
    };
}

type ItemPanelTarget =
    | { kind: 'item'; itemId: string; startEditing: boolean }
    | { kind: 'draft'; draftId: string }
    | { kind: 'create'; values: Partial<StoryBeat> };

// ----------------- COMPONENT -----------------

export function NewTimeline({
    projectId,
    tabs,
    categoryData,
    items,
    entityOptions,
    chapterOptions,
    onSwitchLayout,
    onAutoDetect,
    onSaveItem,
    onDeleteItem,
    onOpenEntityForItem,
    onOpenChapterForItem,
}: {
    projectId: string;
    tabs: FileTab[];
    categoryData: Record<string, TimelineDataItem[]>;
    items: StoryBeat[];
    entityOptions: { id: string; name: string; type: CompendiumCategory }[];
    chapterOptions: { id: string; title: string }[];
    onSwitchLayout: () => void;
    onAutoDetect?: () => Promise<number | null>;
    onSaveItem: (
        data: Partial<StoryBeat>,
        id?: string
    ) => Promise<StoryBeat | undefined>;
    onDeleteItem: (id: string) => Promise<void>;
    onOpenEntityForItem: (ev: StoryBeat) => void;
    onOpenChapterForItem: (ev: StoryBeat) => void;
}) {
    const [openTabsChecked, setOpenTabsChecked] = useState<boolean>(
        () => loadTimelinePrefs(projectId).openTabsChecked
    );

    // Lane selection — each key is `${section}::${id}`; one lane per key.
    // Restored from localStorage (active categoryDataChips).
    const [selectedItems, setSelectedItems] = useState<Set<string>>(
        () => new Set(loadTimelinePrefs(projectId).selectedItems)
    );

    // Unassigned tray items (persisted per project)
    const [drafts, setDrafts] = useState<TimelineItemDraft[]>(
        () => loadTimelinePrefs(projectId).drafts
    );
    const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

    // Floating item panel
    const [panelTarget, setPanelTarget] = useState<ItemPanelTarget | null>(
        null
    );
    const [panelKey, setPanelKey] = useState(0);
    const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
    const [dragItemId, setDragItemId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<{
        colIndex: number;
        rowKey: string;
    } | null>(null);
    const [resizeState, setResizeState] = useState<{
        itemId: string;
        edge: 'start' | 'end';
        startX: number;
        originalStart: number;
        originalEnd: number;
        currentStart: number;
        currentEnd: number;
    } | null>(null);

    // Timeline granularity & anchor date states
    const [granularity, setGranularity] = useState<TimeGranularity>('year');
    const [anchorDate, setAnchorDate] = useState<Date>(new Date());
    const [periods, setPeriods] = useState<ColumnPeriod[]>([]);

    // Grid view toggles
    const [hideEmptyCellVisuals, setHideEmptyCellVisuals] = useState(false);
    const [skipEmptyCells, setSkipEmptyCells] = useState(false);
    const [hideEmptyColumns, setHideEmptyColumns] = useState(false);
    const [hideEmptyLanes, setHideEmptyLanes] = useState(false);

    // Row focus requested by clicking a categoryDataChip
    const [pendingRowFocus, setPendingRowFocus] = useState<{
        key: string;
        nonce: number;
    } | null>(null);
    const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);

    const [pendingItemJump, setPendingItemJump] = useState<{
        itemId: string;
        dateOrder: number;
    } | null>(null);

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const colLabelsPaneRef = useRef<HTMLDivElement>(null);
    const rowLabelsPaneRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const focusTimerRef = useRef<number | null>(null);
    const rowFocusTimerRef = useRef<number | null>(null);
    const rowLabelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const isPrependingRef = useRef(false);

    // Anchor the timeline on the earliest real event the first time items load,
    // so the grid opens showing content instead of an arbitrary "today".
    const autoAnchoredRef = useRef(false);

    // Restored from localStorage (nodeIndicator / checked filter state).
    const [timelineFilters, setTimelineFilters] = useState<timelineFilterBtn[]>(
        () => loadTimelinePrefs(projectId).timelineFilters
    );

    // Persist chips, filter checks and unassigned drafts per project.
    const stateProjectIdRef = useRef(projectId);
    useEffect(() => {
        stateProjectIdRef.current = projectId;
        const prefs = loadTimelinePrefs(projectId);
        setOpenTabsChecked(prefs.openTabsChecked);
        setTimelineFilters(prefs.timelineFilters);
        setSelectedItems(new Set(prefs.selectedItems));
        setDrafts(prefs.drafts);
        setActiveDraftId(null);
        setPanelTarget(null);
    }, [projectId]);

    useEffect(() => {
        if (stateProjectIdRef.current !== projectId) return;
        try {
            localStorage.setItem(
                timelineStorageKey(projectId),
                JSON.stringify({
                    version: TIMELINE_PREFS_VERSION,
                    openTabsChecked,
                    timelineFilters,
                    selectedItems: [...selectedItems],
                    drafts,
                })
            );
        } catch {
            // ignore storage failures
        }
    }, [projectId, openTabsChecked, timelineFilters, selectedItems, drafts]);

    // Keep the detached label panes aligned with the grid's scroll position.
    const syncLabelPanes = useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return;
        if (colLabelsPaneRef.current) {
            colLabelsPaneRef.current.scrollLeft = container.scrollLeft;
        }
        if (rowLabelsPaneRef.current) {
            rowLabelsPaneRef.current.scrollTop = container.scrollTop;
        }
    }, []);

    // Build timeline column units around anchorDate
    const initializePeriods = useCallback(
        (center: Date, level: TimeGranularity) => {
            const list: ColumnPeriod[] = [];
            for (let i = -BUFFER_SIZE; i <= BUFFER_SIZE; i++) {
                list.push(createPeriod(addUnits(center, level, i), level));
            }
            setPeriods(list);

            requestAnimationFrame(() => {
                if (scrollContainerRef.current) {
                    const targetLeft =
                        BUFFER_SIZE * COLUMN_WIDTH -
                        scrollContainerRef.current.clientWidth / 2 +
                        COLUMN_WIDTH / 2;
                    scrollContainerRef.current.scrollLeft = Math.max(
                        0,
                        targetLeft
                    );
                    syncLabelPanes();
                }
            });
        },
        [syncLabelPanes]
    );

    useEffect(() => {
        initializePeriods(anchorDate, granularity);
    }, [granularity, anchorDate, initializePeriods]);

    // Compact columns start at the first event instead of the buffer centre.
    useEffect(() => {
        if (!hideEmptyColumns) return;
        const id = requestAnimationFrame(() => {
            const container = scrollContainerRef.current;
            if (container) {
                container.scrollLeft = 0;
                syncLabelPanes();
            }
        });
        return () => cancelAnimationFrame(id);
    }, [hideEmptyColumns, granularity, anchorDate, syncLabelPanes]);

    // Anchor on the first real event once it arrives (per mount)
    useEffect(() => {
        if (items.length === 0 || autoAnchoredRef.current) return;
        autoAnchoredRef.current = true;
        const minOrder = Math.min(...items.map((e) => e.dateOrder));
        setAnchorDate(dateFromOrder(minOrder));
    }, [items]);

    // Invert scrolling: standard wheel = horizontal, Shift + wheel = vertical
    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const handleWheel = (e: WheelEvent) => {
            if (e.shiftKey) {
                // Shift key is held: scroll vertically
                container.scrollTop += e.deltaY !== 0 ? e.deltaY : e.deltaX;
            } else {
                // Normal wheel: scroll horizontally
                container.scrollLeft += e.deltaY !== 0 ? e.deltaY : e.deltaX;
            }
            e.preventDefault();
        };

        container.addEventListener('wheel', handleWheel, { passive: false });
        return () => {
            container.removeEventListener('wheel', handleWheel);
        };
    }, []);

    // Infinite horizontal scroll: prepends previous periods on the left, appends feature periods on the right
    const handleScroll = useCallback(() => {
        // Keep labels aligned even while a prepend is in flight.
        syncLabelPanes();

        const container = scrollContainerRef.current;

        if (
            !container ||
            hideEmptyColumns ||
            periods.length === 0 ||
            isPrependingRef.current
        )
            return;

        const { scrollLeft, scrollWidth, clientWidth } = container;
        const THRESHOLD = 250;

        // SCROLL LEFT: add previous periods without jumping
        if (scrollLeft < THRESHOLD) {
            isPrependingRef.current = true;
            const first = periods[0].startDate;
            const additions: ColumnPeriod[] = [];
            const BATCH = 6;

            for (let i = BATCH; i >= 1; i--) {
                additions.push(
                    createPeriod(addUnits(first, granularity, -i), granularity)
                );
            }

            const addedWidth = BATCH * COLUMN_WIDTH;
            setPeriods((prev) => [...additions, ...prev]);

            requestAnimationFrame(() => {
                container.scrollLeft += addedWidth;
                syncLabelPanes();
                isPrependingRef.current = false;
            });
        }
        // SCROLL RIGHT: add future periods
        else if (scrollWidth - (scrollLeft + clientWidth) < THRESHOLD) {
            const last = periods[periods.length - 1].startDate;
            const additions: ColumnPeriod[] = [];
            const BATCH = 6;

            for (let i = 1; i <= BATCH; i++) {
                additions.push(
                    createPeriod(addUnits(last, granularity, i), granularity)
                );
            }

            setPeriods((prev) => [...prev, ...additions]);
        }
    }, [periods, granularity, syncLabelPanes, hideEmptyColumns]);

    // Hierarchy zoom: year -> month -> week -> day
    const handleZoomIn = (period: ColumnPeriod) => {
        const zoomOrder: Record<TimeGranularity, TimeGranularity | null> = {
            year: 'month',
            month: 'week',
            week: 'day',
            day: null,
        };
        const next = zoomOrder[granularity];
        if (next) {
            setAnchorDate(period.startDate);
            setGranularity(next);
        }
    };

    const handleZoomOut = () => {
        const zoomBack: Record<TimeGranularity, TimeGranularity | null> = {
            day: 'week',
            week: 'month',
            month: 'year',
            year: null,
        };
        const prev = zoomBack[granularity];
        if (prev) {
            setGranularity(prev);
        }
    };

    useEffect(() => {
        const active = new Set(
            getCheckedSectionKeys(timelineFilters, openTabsChecked)
        );

        setSelectedItems((prev) => {
            let changed = false;
            const next = new Set<string>();

            for (const key of prev) {
                const separator = key.indexOf('::');
                const section =
                    separator === -1 ? key : key.slice(0, separator);

                if (active.has(section)) {
                    next.add(key);
                } else {
                    changed = true;
                }
            }

            return changed ? next : prev;
        });
    }, [timelineFilters, openTabsChecked]);

    const handleToggleItem = useCallback(
        (key: string) => {
            const isAdding = !selectedItems.has(key);
            setSelectedItems((prev) => {
                const next = new Set(prev);
                if (next.has(key)) {
                    next.delete(key);
                } else {
                    next.add(key);
                }
                return next;
            });

            // A chip click that creates a lane should reveal its row label.
            if (isAdding) {
                setPendingRowFocus((prev) => ({
                    key,
                    nonce: (prev?.nonce ?? 0) + 1,
                }));
            }
        },
        [selectedItems]
    );

    const handleToggleSectionItems = useCallback(
        (sectionKey: string, itemIds: string[]) => {
            const keys = itemIds.map((id) => `${sectionKey}::${id}`);
            if (keys.length === 0) return;

            const allSelected = keys.every((key) => selectedItems.has(key));

            if (allSelected) {
                setSelectedItems((prev) => {
                    const next = new Set(prev);
                    for (const key of keys) next.delete(key);
                    return next;
                });
                return;
            }

            if (sectionKey === 'opened tabs') {
                setOpenTabsChecked(true);
            } else {
                setTimelineFilters((prev) =>
                    prev.map((cat) =>
                        cat.subCat?.some((sub) => sub.key === sectionKey)
                            ? {
                                  ...cat,
                                  subCat: cat.subCat.map((sub) =>
                                      sub.key === sectionKey
                                          ? { ...sub, checked: true }
                                          : sub
                                  ),
                              }
                            : cat
                    )
                );
            }

            setSelectedItems((prev) => {
                const next = new Set(prev);
                for (const key of keys) next.add(key);
                return next;
            });

            const lastKey = keys[keys.length - 1];
            setPendingRowFocus((prev) => ({
                key: lastKey,
                nonce: (prev?.nonce ?? 0) + 1,
            }));
        },
        [selectedItems]
    );

    const hasAnySelected =
        openTabsChecked ||
        timelineFilters.some(
            (filt) =>
                filt.checked ||
                (filt.subCat && filt.subCat.some((sub) => sub.checked))
        );

    const handleToggleAllOrClear = () => {
        if (hasAnySelected) {
            setOpenTabsChecked(false);
            setTimelineFilters((prev) =>
                prev.map((item) => ({
                    ...item,
                    checked: false,
                    subCat: item.subCat?.map((sub) => ({
                        ...sub,
                        checked: false,
                    })),
                }))
            );
        } else {
            setOpenTabsChecked(true);
            setTimelineFilters((prev) =>
                prev.map((item) => ({
                    ...item,
                    checked: true,
                    subCat: item.subCat?.map((sub) => ({
                        ...sub,
                        checked: true,
                    })),
                }))
            );
        }
    };

    // ---- LANES (rows) & EVENT-TO-CELL RESOLUTION ----

    // One lane per selected dock item. Rows are "the data", columns are dates.
    // Opened tabs are a convenience lane, so skip one when the same underlying
    // chapter/entity already has its own lane selected (and dedupe tabs).
    // Story beats are consolidated into one lane.
    const visibleRows = useMemo<TimelineLane[]>(() => {
        const nonTabIds = new Set<string>();
        for (const key of selectedItems) {
            const sep = key.indexOf('::');
            if (sep === -1) continue;
            const section = key.slice(0, sep);
            if (section === 'opened tabs') continue;
            const id = key.slice(sep + 2);
            if ((categoryData[section] ?? []).some((i) => i.id === id)) {
                nonTabIds.add(id);
            }
        }

        const rows: TimelineLane[] = [];
        const seenTabIds = new Set<string>();
        let hasStoryBeatLane = false;
        for (const key of selectedItems) {
            const sep = key.indexOf('::');
            if (sep === -1) continue;
            const section = key.slice(0, sep);
            const id = key.slice(sep + 2);

            if (section === 'opened tabs') {
                if (nonTabIds.has(id) || seenTabIds.has(id)) continue;
                const tab = tabs.find((t) => t.id === id);
                if (tab) {
                    seenTabIds.add(id);
                    rows.push({ key, section, id, label: tab.name });
                }
                continue;
            }

            if (section === 'story beats') {
                if (hasStoryBeatLane) continue;
                hasStoryBeatLane = true;
                rows.push({
                    key: 'story beats::all',
                    section,
                    id: 'all',
                    label: 'Story Beats',
                });
                continue;
            }

            const item = (categoryData[section] ?? []).find((i) => i.id === id);
            if (item) rows.push({ key, section, id, label: item.label });
        }
        return rows;
    }, [selectedItems, categoryData, tabs]);

    // Raw ids referenced by items, used to evaluate whether a lane has items.
    const eventReferencedIds = useMemo(() => {
        const ids = new Set<string>();
        for (const ev of items) {
            if (ev.chapterId) ids.add(ev.chapterId);
            if (ev.entityId) ids.add(ev.entityId);
        }
        return ids;
    }, [items]);

    const lanesWithEvents = useMemo(() => {
        const keys = new Set<string>();
        for (const ev of items) {
            if (ev.chapterId) keys.add(`chapters::${ev.chapterId}`);
            if (ev.entityType && ev.entityId) {
                keys.add(`${ev.entityType}::${ev.entityId}`);
            }
            if (ev.eventType === 'story_beat') keys.add('story beats::all');
        }
        return keys;
    }, [items]);

    // "Hide empty lanes" removes lanes that have no items at all.
    const displayRows = useMemo<TimelineLane[]>(() => {
        if (!hideEmptyLanes) return visibleRows;
        return visibleRows.filter(
            (row) =>
                lanesWithEvents.has(row.key) ||
                (row.section === 'opened tabs' &&
                    eventReferencedIds.has(row.id))
        );
    }, [visibleRows, hideEmptyLanes, lanesWithEvents, eventReferencedIds]);

    // Compact, event-only periods used while "hide empty columns" is active.
    const compactPeriods = useMemo<ColumnPeriod[]>(() => {
        if (!hideEmptyColumns) return [];
        const scope = compactScopeRange(granularity, anchorDate);
        const byKey = new Map<string, ColumnPeriod>();

        for (const ev of items) {
            const date = dateFromOrder(ev.dateOrder);
            if (scope && (date < scope.start || date >= scope.end)) continue;
            const period = createPeriod(date, granularity);
            if (!byKey.has(period.key)) byKey.set(period.key, period);
        }

        return [...byKey.values()].sort(
            (a, b) => a.startDate.getTime() - b.startDate.getTime()
        );
    }, [hideEmptyColumns, items, granularity, anchorDate]);

    // The periods actually drawn in the grid.
    const gridPeriods = hideEmptyColumns ? compactPeriods : periods;

    // Each column maps to a [startOrder, endOrder) range of dateOrder values so
    // items can be resolved to a column by their real date.
    const gridPeriodOrders = useMemo(
        () => gridPeriods.map((period) => periodOrderRange(period)),
        [gridPeriods]
    );

    // Group visible items into cells keyed `${colIndex}|${laneKey}`.
    // An event renders in the lane of its entity and/or its chapter.
    const itemsByCell = useMemo(() => {
        const map = new Map<string, StoryBeat[]>();
        const rowIndexByKey = new Map(
            displayRows.map((row, index) => [row.key, index])
        );

        for (const ev of items) {
            const startCol = gridPeriodOrders.findIndex(
                (range) =>
                    ev.dateOrder >= range.startOrder &&
                    ev.dateOrder < range.endOrder
            );
            const evEnd = ev.endDateOrder ?? ev.dateOrder;
            const endCol = gridPeriodOrders.findIndex(
                (range) => evEnd >= range.startOrder && evEnd < range.endOrder
            );
            if (startCol === -1 && endCol === -1) continue;
            const from = startCol === -1 ? 0 : startCol;
            const to = endCol === -1 ? gridPeriodOrders.length - 1 : endCol;

            const addTo = (laneKey: string) => {
                for (let colIndex = from; colIndex <= to; colIndex++) {
                    const cellKey = `${colIndex}|${laneKey}`;
                    const list = map.get(cellKey);
                    if (list) {
                        if (!list.some((x) => x.id === ev.id)) list.push(ev);
                    } else map.set(cellKey, [ev]);
                }
            };

            if (
                ev.chapterId &&
                rowIndexByKey.has(`chapters::${ev.chapterId}`)
            ) {
                addTo(`chapters::${ev.chapterId}`);
            }
            if (ev.entityType && ev.entityId) {
                const laneKey = `${ev.entityType}::${ev.entityId}`;
                if (rowIndexByKey.has(laneKey)) addTo(laneKey);
            }
            if (ev.eventType === 'story_beat') {
                const laneKey = 'story beats::all';
                if (rowIndexByKey.has(laneKey)) addTo(laneKey);
            }
        }
        return map;
    }, [items, displayRows, gridPeriodOrders]);

    const rowLayout = useMemo(() => {
        const slotByItemId = new Map<string, number>();
        const slotsByRow = new Map<string, number>();

        for (const row of displayRows) {
            const rowItems = items.filter((item) => {
                if (row.section === 'chapters')
                    return item.chapterId === row.id;
                if (ENTITY_SECTIONS.includes(row.section))
                    return (
                        item.entityType === row.section &&
                        item.entityId === row.id
                    );
                if (row.section === 'story beats')
                    return item.eventType === 'story_beat';
                return false;
            });
            const unique = Array.from(
                new Map(rowItems.map((i) => [i.id, i])).values()
            );
            unique.sort((a, b) => {
                if (a.dateOrder !== b.dateOrder)
                    return a.dateOrder - b.dateOrder;
                const aEnd = a.endDateOrder ?? a.dateOrder;
                const bEnd = b.endDateOrder ?? b.dateOrder;
                return bEnd - b.dateOrder - (aEnd - a.dateOrder);
            });
            const slotEnds: number[] = [];
            for (const item of unique) {
                const start = item.dateOrder;
                const end = item.endDateOrder ?? item.dateOrder;
                let slot = slotEnds.findIndex((slotEnd) => start > slotEnd);
                if (slot === -1) {
                    slot = slotEnds.length;
                    slotEnds.push(end);
                } else {
                    slotEnds[slot] = end;
                }
                slotByItemId.set(`${row.key}::${item.id}`, slot);
            }
            slotsByRow.set(row.key, Math.max(1, slotEnds.length));
        }

        return { slotByItemId, slotsByRow };
    }, [items, displayRows]);

    // Which grid columns survive the "hide empty columns" filter.
    const displayColIndexes = useMemo(() => {
        const all = gridPeriods.map((_, index) => index);
        if (!hideEmptyColumns) return all;
        return all.filter((index) =>
            displayRows.some(
                (row) =>
                    (itemsByCell.get(`${index}|${row.key}`)?.length ?? 0) > 0
            )
        );
    }, [gridPeriods, hideEmptyColumns, displayRows, itemsByCell]);

    const hasGridRows = displayRows.length > 0;
    const ITEM_SLOT_HEIGHT = 28;
    const ITEM_SLOT_GAP = 4;
    const ITEM_TOP_PAD = 6;

    useEffect(() => {
        const labels = rowLabelsPaneRef.current;
        if (!labels) return;

        const handleWheel = (e: WheelEvent) => {
            const container = scrollContainerRef.current;
            if (!container) return;
            const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
            if (delta === 0) return;
            e.preventDefault();
            container.scrollTop += delta;
            syncLabelPanes();
        };

        labels.addEventListener('wheel', handleWheel, { passive: false });
        return () => {
            labels.removeEventListener('wheel', handleWheel);
        };
    }, [hasGridRows, syncLabelPanes]);

    // ---- ENTITY FILTER STATUS ----

    const hasEntityFilter = selectedItems.size > 0;

    // Distinct real items that belong to at least one selected lane. The old
    // status bar counted dummy PlacedEvent.entityKeys; this mirrors the intent.
    const entityMatchCount = useMemo(() => {
        if (!hasEntityFilter) return 0;
        const matches = new Set<string>();
        for (const ev of items) {
            if (
                ev.chapterId &&
                selectedItems.has(`chapters::${ev.chapterId}`)
            ) {
                matches.add(ev.id);
            }
            if (
                ev.entityType &&
                ev.entityId &&
                selectedItems.has(`${ev.entityType}::${ev.entityId}`)
            ) {
                matches.add(ev.id);
            }
            if (
                ev.eventType === 'story_beat' &&
                Array.from(selectedItems).some((k) =>
                    k.startsWith('story beats::')
                )
            ) {
                matches.add(ev.id);
            }
        }
        return matches.size;
    }, [items, selectedItems, hasEntityFilter]);

    // ---- UNASSIGNED DRAFTS, FLOATING PANEL & LANE NAVIGATION ----

    // The tray draft currently armed for placement (if any).
    const activeDraft = useMemo(
        () =>
            activeDraftId
                ? (drafts.find((d) => d.id === activeDraftId) ?? null)
                : null,
        [activeDraftId, drafts]
    );

    // Belt-and-suspenders: clear the arm if its draft disappears.
    useEffect(() => {
        if (activeDraftId && !drafts.some((d) => d.id === activeDraftId)) {
            setActiveDraftId(null);
        }
    }, [activeDraftId, drafts]);

    function openPanel(target: ItemPanelTarget) {
        setPanelTarget(target);
        // Remount the panel so its form state resets for the new target.
        setPanelKey((key) => key + 1);
    }

    function closePanel() {
        setPanelTarget(null);
    }

    function handleAddDraft() {
        const draft = createItemDraft();
        draft.dateOrder = gridPeriodOrders[0]?.startOrder ?? 0;
        setDrafts((prev) => [...prev, draft]);
        setActiveDraftId(draft.id);
        openPanel({ kind: 'draft', draftId: draft.id });
    }

    function handleSelectDraft(id: string) {
        if (!id) {
            setActiveDraftId(null);
            setPanelTarget(null);
            return;
        }
        if (!drafts.some((d) => d.id === id)) return;
        setActiveDraftId(id);
        openPanel({ kind: 'draft', draftId: id });
    }

    function updateDraft(id: string, patch: Partial<StoryBeat>) {
        setDrafts((prev) =>
            prev.map((draft) => {
                if (draft.id !== id) return draft;
                return {
                    ...draft,
                    title: patch.title ?? draft.title,
                    description:
                        patch.description !== undefined
                            ? patch.description
                            : draft.description,
                    inStoryDate:
                        patch.inStoryDate !== undefined
                            ? patch.inStoryDate
                            : draft.inStoryDate,
                    dateOrder: patch.dateOrder ?? draft.dateOrder,
                    endInStoryDate:
                        (patch as any).endInStoryDate !== undefined
                            ? (patch as any).endInStoryDate
                            : (draft as any).endInStoryDate,
                    endDateOrder:
                        (patch as any).endDateOrder !== undefined
                            ? (patch as any).endDateOrder
                            : (draft as any).endDateOrder,
                    eventType: patch.eventType ?? draft.eventType,
                    fieldType:
                        patch.fieldType !== undefined
                            ? patch.fieldType
                            : draft.fieldType,
                    entityType:
                        patch.entityType !== undefined
                            ? patch.entityType
                            : draft.entityType,
                    entityId:
                        patch.entityId !== undefined
                            ? patch.entityId
                            : draft.entityId,
                    chapterId:
                        patch.chapterId !== undefined
                            ? patch.chapterId
                            : draft.chapterId,
                    beatType:
                        ((patch as any).beatType as any) ??
                        (draft as any).beatType,
                } as TimelineItemDraft;
            })
        );
    }

    function discardDraft(id: string) {
        setDrafts((prev) => prev.filter((d) => d.id !== id));
        if (activeDraftId === id) setActiveDraftId(null);
        if (panelTarget?.kind === 'draft' && panelTarget.draftId === id) {
            setPanelTarget(null);
        }
    }

    // Place an armed draft into a cell: the cell's lane wins for chapter/entity,
    // the cell's column start wins for the date.
    async function placeDraft(
        draft: TimelineItemDraft,
        row: TimelineLane,
        colIndex: number
    ) {
        const values: Partial<StoryBeat> = {
            ...draftToPartial(draft),
            title: draft.title.trim() || 'Untitled Item',
            dateOrder: gridPeriodOrders[colIndex].startOrder,
        };
        if (row.section === 'chapters') {
            values.chapterId = row.id;
        } else if (ENTITY_SECTIONS.includes(row.section)) {
            values.entityType = row.section;
            values.entityId = row.id;
            values.fieldType =
                BEAT_FIELD_TYPE_BY_CATEGORY[row.section as CompendiumCategory];
        }

        const saved = await onSaveItem(values);
        setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
        setActiveDraftId(null);

        if (saved) {
            openPanel({
                kind: 'item',
                itemId: saved.id,
                startEditing: false,
            });
        } else {
            setPanelTarget(null);
        }
    }

    // Clicking a cell: armed draft → place it; occupied → open its first item;
    // empty → open a create panel prefilled with the cell's date + lane.
    function handleCellClick(colIndex: number, row: TimelineLane) {
        if (activeDraft) {
            void placeDraft(activeDraft, row, colIndex);
            return;
        }

        const cellItems = itemsByCell.get(`${colIndex}|${row.key}`);
        if (cellItems && cellItems.length > 0) {
            openPanel({
                kind: 'item',
                itemId: cellItems[0].id,
                startEditing: false,
            });
            return;
        }

        const values: Partial<StoryBeat> = {
            title: '',
            dateOrder: gridPeriodOrders[colIndex].startOrder,
            eventType: 'milestone',
        };
        if (row.section === 'chapters') {
            values.chapterId = row.id;
        } else if (ENTITY_SECTIONS.includes(row.section)) {
            values.entityType = row.section;
            values.entityId = row.id;
            values.fieldType =
                BEAT_FIELD_TYPE_BY_CATEGORY[row.section as CompendiumCategory];
        }
        openPanel({ kind: 'create', values });
    }

    const firstItemByLane = useMemo(() => {
        const map = new Map<string, StoryBeat>();
        const laneKeys = new Set(displayRows.map((row) => row.key));

        const consider = (laneKey: string, item: StoryBeat) => {
            if (!laneKeys.has(laneKey)) return;
            const current = map.get(laneKey);
            if (!current || item.dateOrder < current.dateOrder) {
                map.set(laneKey, item);
            }
        };

        for (const item of items) {
            if (item.chapterId) {
                consider(`chapters::${item.chapterId}`, item);
            }
            if (item.entityType && item.entityId) {
                consider(`${item.entityType}::${item.entityId}`, item);
            }
            if (item.eventType === 'story_beat') {
                consider('story beats::all', item);
            }
        }

        return map;
    }, [items, displayRows]);

    const flashItem = useCallback((itemId: string) => {
        setFocusedItemId(itemId);
        if (focusTimerRef.current !== null) {
            window.clearTimeout(focusTimerRef.current);
        }
        focusTimerRef.current = window.setTimeout(() => {
            setFocusedItemId(null);
            focusTimerRef.current = null;
        }, 1600);
    }, []);

    function handleRowLabelClick(row: TimelineLane) {
        const firstItem = firstItemByLane.get(row.key);
        if (!firstItem) return;

        const colIndex = gridPeriodOrders.findIndex(
            (range) =>
                firstItem.dateOrder >= range.startOrder &&
                firstItem.dateOrder < range.endOrder
        );

        if (colIndex === -1) {
            setPendingItemJump({
                itemId: firstItem.id,
                dateOrder: firstItem.dateOrder,
            });
            setAnchorDate(dateFromOrder(firstItem.dateOrder));
            return;
        }

        const container = scrollContainerRef.current;
        const renderCol = displayColIndexes.indexOf(colIndex);
        if (container && renderCol !== -1) {
            const targetLeft =
                renderCol * COLUMN_WIDTH -
                container.clientWidth / 2 +
                COLUMN_WIDTH / 2;
            container.scrollTo({
                left: Math.max(0, targetLeft),
                behavior: 'smooth',
            });
        }

        flashItem(firstItem.id);
    }

    // Reveal a lane's row label after its dock chip was clicked.
    useLayoutEffect(() => {
        if (!pendingRowFocus) return;

        const rowIndex = displayRows.findIndex(
            (row) => row.key === pendingRowFocus.key
        );
        if (rowIndex === -1) {
            setPendingRowFocus(null);
            return;
        }

        const container = scrollContainerRef.current;
        if (container) {
            const targetTop =
                rowIndex * ROW_HEIGHT -
                container.clientHeight / 2 +
                ROW_HEIGHT / 2;
            container.scrollTo({
                top: Math.max(0, targetTop),
                behavior: 'smooth',
            });
            syncLabelPanes();
        }

        rowLabelRefs.current
            .get(pendingRowFocus.key)
            ?.focus({ preventScroll: true });

        setFocusedRowKey(pendingRowFocus.key);
        if (rowFocusTimerRef.current !== null) {
            window.clearTimeout(rowFocusTimerRef.current);
        }
        rowFocusTimerRef.current = window.setTimeout(() => {
            setFocusedRowKey(null);
            rowFocusTimerRef.current = null;
        }, 1600);

        setPendingRowFocus(null);
    }, [pendingRowFocus, displayRows, syncLabelPanes]);

    useLayoutEffect(() => {
        if (!pendingItemJump) return;

        const colIndex = gridPeriodOrders.findIndex(
            (range) =>
                pendingItemJump.dateOrder >= range.startOrder &&
                pendingItemJump.dateOrder < range.endOrder
        );
        if (colIndex === -1) return;

        const renderCol = displayColIndexes.indexOf(colIndex);
        if (renderCol === -1) return;

        const { itemId } = pendingItemJump;

        const frame = requestAnimationFrame(() => {
            const container = scrollContainerRef.current;
            if (container) {
                const targetLeft =
                    renderCol * COLUMN_WIDTH -
                    container.clientWidth / 2 +
                    COLUMN_WIDTH / 2;
                container.scrollTo({
                    left: Math.max(0, targetLeft),
                    behavior: 'smooth',
                });
                syncLabelPanes();
            }
            flashItem(itemId);
            setPendingItemJump(null);
        });

        return () => cancelAnimationFrame(frame);
    }, [
        pendingItemJump,
        gridPeriodOrders,
        displayColIndexes,
        flashItem,
        syncLabelPanes,
    ]);

    useEffect(
        () => () => {
            if (focusTimerRef.current !== null) {
                window.clearTimeout(focusTimerRef.current);
            }
            if (rowFocusTimerRef.current !== null) {
                window.clearTimeout(rowFocusTimerRef.current);
            }
        },
        []
    );

    // Esc / outside click closes event/create panels. A draft panel stays put
    // until the draft is discarded, its ✕ is pressed, or another chip is picked.
    useEffect(() => {
        if (!panelTarget) return;
        if (panelTarget.kind === 'draft') return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPanelTarget(null);
        };
        const handleMouseDown = (e: MouseEvent) => {
            const el = panelRef.current;
            if (el && e.target instanceof Node && el.contains(e.target)) return;
            setPanelTarget(null);
        };

        window.addEventListener('keydown', handleKeyDown);
        document.addEventListener('mousedown', handleMouseDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('mousedown', handleMouseDown);
        };
    }, [panelTarget]);

    // Resolve the current panel target to real data. Falls back to null when
    // the referenced event/draft has vanished.
    const panelItem =
        panelTarget?.kind === 'item'
            ? (items.find((item) => item.id === panelTarget.itemId) ?? null)
            : null;
    const panelDraft =
        panelTarget?.kind === 'draft'
            ? (drafts.find((d) => d.id === panelTarget.draftId) ?? null)
            : null;
    const panelCreate =
        panelTarget?.kind === 'create' ? panelTarget.values : null;
    const panelOpen =
        !!panelTarget && !!(panelItem || panelDraft || panelCreate);

    async function handlePanelSave(values: Partial<StoryBeat>) {
        if (!panelTarget || panelTarget.kind === 'draft') return;
        const id = panelTarget.kind === 'item' ? panelTarget.itemId : undefined;
        const saved = await onSaveItem(values, id);
        if (saved) {
            openPanel({
                kind: 'item',
                itemId: saved.id,
                startEditing: false,
            });
        } else {
            setPanelTarget(null);
        }
    }

    async function handlePanelDelete() {
        if (panelTarget?.kind !== 'item') return;
        await onDeleteItem(panelTarget.itemId);
        setPanelTarget(null);
    }

    function handlePanelOpenEntity() {
        if (panelItem) onOpenEntityForItem(panelItem);
    }

    function handlePanelOpenChapter() {
        if (panelItem) onOpenChapterForItem(panelItem);
    }

    function handleDragStartItem(e: React.DragEvent, itemId: string) {
        if (resizeState) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('text/plain', itemId);
        e.dataTransfer.effectAllowed = 'move';
        setDragItemId(itemId);
    }

    function handleDragEndItem() {
        setDragItemId(null);
        setDropTarget(null);
    }

    function beginResize(
        e: React.MouseEvent,
        item: StoryBeat,
        edge: 'start' | 'end'
    ) {
        e.preventDefault();
        e.stopPropagation();
        const start = item.dateOrder;
        const end = item.endDateOrder ?? item.dateOrder;
        setResizeState({
            itemId: item.id,
            edge,
            startX: e.clientX,
            originalStart: start,
            originalEnd: end,
            currentStart: start,
            currentEnd: end,
        });
    }

    useEffect(() => {
        if (!resizeState) return;
        const onMove = (ev: MouseEvent) => {
            const deltaCols = Math.round(
                (ev.clientX - resizeState.startX) / COLUMN_WIDTH
            );
            const deltaDays = deltaCols; // approximation at day-order level; column width maps to period but order is day-based
            setResizeState((prev) => {
                if (!prev) return prev;
                let currentStart = prev.originalStart;
                let currentEnd = prev.originalEnd;
                if (prev.edge === 'start')
                    currentStart = Math.min(
                        prev.originalStart + deltaDays,
                        currentEnd
                    );
                else
                    currentEnd = Math.max(
                        prev.originalEnd + deltaDays,
                        currentStart
                    );
                return { ...prev, currentStart, currentEnd };
            });
        };
        const onUp = async () => {
            const s = resizeState;
            setResizeState(null);
            if (!s) return;
            if (
                s.currentStart === s.originalStart &&
                s.currentEnd === s.originalEnd
            )
                return;
            const patch: Partial<StoryBeat> = {
                dateOrder: s.currentStart,
                endDateOrder:
                    s.currentEnd === s.currentStart ? null : s.currentEnd,
                inStoryDate: periodLabelForOrder(s.currentStart),
                endInStoryDate:
                    s.currentEnd === s.currentStart
                        ? null
                        : periodLabelForOrder(s.currentEnd),
            };
            await onSaveItem(patch, s.itemId);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp, { once: true });
        return () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
    }, [resizeState, onSaveItem]);

    function handleDragOverCell(
        e: React.DragEvent,
        colIndex: number,
        rowKey: string
    ) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDropTarget({ colIndex, rowKey });
    }

    async function handleDropOnCell(
        e: React.DragEvent,
        colIndex: number,
        row: TimelineLane
    ) {
        e.preventDefault();
        const itemId = e.dataTransfer.getData('text/plain') || dragItemId;
        setDragItemId(null);
        setDropTarget(null);
        if (!itemId) return;
        const item = items.find((i) => i.id === itemId);
        if (!item) return;

        const dateOrder =
            gridPeriodOrders[colIndex]?.startOrder ?? item.dateOrder;
        const duration = (item.endDateOrder ?? item.dateOrder) - item.dateOrder;
        const patch: Partial<StoryBeat> = {
            dateOrder,
            endDateOrder:
                item.endDateOrder == null
                    ? null
                    : dateOrder + Math.max(0, duration),
            inStoryDate: periodLabelForOrder(dateOrder),
        };
        if (patch.endDateOrder != null)
            patch.endInStoryDate = periodLabelForOrder(patch.endDateOrder);

        if (row.section === 'chapters') {
            patch.chapterId = row.id;
        } else if (ENTITY_SECTIONS.includes(row.section)) {
            patch.entityType = row.section;
            patch.entityId = row.id;
            patch.fieldType =
                BEAT_FIELD_TYPE_BY_CATEGORY[row.section as CompendiumCategory];
        } else if (row.section === 'story beats') {
            patch.eventType = 'story_beat';
            patch.beatType = (item.beatType as any) || 'custom';
        }

        await onSaveItem(patch, item.id);
    }

    return (
        <div className={styles.timelineGridWrapper}>
            <div className={styles.gridControlHeader}>
                {hasEntityFilter && (
                    <div className={styles.entityFilterStatus}>
                        <span>
                            {selectedItems.size} entity filter
                            {selectedItems.size === 1 ? '' : 's'}
                            <span className={styles.entityFilterCount}>
                                {` · ${entityMatchCount} match${
                                    entityMatchCount === 1 ? '' : 'es'
                                }`}
                            </span>
                        </span>
                        <button
                            type="button"
                            className={styles.entityFilterClear}
                            onClick={() => setSelectedItems(new Set())}
                        >
                            Clear
                        </button>
                    </div>
                )}

                {/* Granularity & Zoom Out indicator */}
                <div
                    style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        marginRight: 'auto',
                        marginLeft: 12,
                    }}
                >
                    <span
                        style={{
                            fontSize: 13,
                            textTransform: 'uppercase',
                            opacity: 0.8,
                        }}
                    >
                        Scale: <strong>{granularity}</strong>
                    </span>
                    {granularity !== 'year' && (
                        <button
                            type="button"
                            className={styles.entityFilterClear}
                            onClick={handleZoomOut}
                        >
                            &larr; Zoom Out
                        </button>
                    )}
                </div>

                <div
                    className={styles.gridViewControls}
                    role="group"
                    aria-label="Grid view"
                >
                    <span className={styles.gridViewLabel}>Grid</span>
                    <button
                        type="button"
                        className={`${styles.gridToggleBtn} ${
                            hideEmptyCellVisuals ? styles.gridToggleActive : ''
                        }`}
                        aria-pressed={hideEmptyCellVisuals}
                        title="Hide borders and backgrounds on empty cells (they stay clickable)"
                        onClick={() =>
                            setHideEmptyCellVisuals((value) => !value)
                        }
                    >
                        Hide cell visuals
                    </button>
                    <button
                        type="button"
                        className={`${styles.gridToggleBtn} ${
                            skipEmptyCells ? styles.gridToggleActive : ''
                        }`}
                        aria-pressed={skipEmptyCells}
                        title="Don't render empty cells at all"
                        onClick={() => setSkipEmptyCells((value) => !value)}
                    >
                        Hide empty cells
                    </button>
                    <button
                        type="button"
                        className={`${styles.gridToggleBtn} ${
                            hideEmptyColumns ? styles.gridToggleActive : ''
                        }`}
                        aria-pressed={hideEmptyColumns}
                        title="Only show date columns that contain items"
                        onClick={() => setHideEmptyColumns((value) => !value)}
                    >
                        Hide empty columns
                    </button>
                    <button
                        type="button"
                        className={`${styles.gridToggleBtn} ${
                            hideEmptyLanes ? styles.gridToggleActive : ''
                        }`}
                        aria-pressed={hideEmptyLanes}
                        title="Only show lanes that contain items"
                        onClick={() => setHideEmptyLanes((value) => !value)}
                    >
                        Hide empty lanes
                    </button>
                </div>

                <button
                    className={styles.switchLayoutBtn}
                    onClick={onSwitchLayout}
                >
                    Switch Layout
                </button>
            </div>

            {/* TIMELINE CANVAS — labels live outside the scrolling grid */}
            <div className={styles.gridBody}>
                {/* COLUMN LABELS (detached from the grid) */}
                <div className={styles.gridHeaderRow}>
                    {hasGridRows && (
                        <div className={styles.gridCorner}>Data lanes</div>
                    )}
                    <div
                        className={styles.colLabelsPane}
                        ref={colLabelsPaneRef}
                    >
                        <div
                            className={styles.colLabelsInner}
                            style={{
                                width: displayColIndexes.length * COLUMN_WIDTH,
                            }}
                        >
                            {displayColIndexes.map((colIndex) => {
                                const period = gridPeriods[colIndex];
                                return (
                                    <div
                                        key={period.key}
                                        onClick={() => handleZoomIn(period)}
                                        title={
                                            granularity !== 'day'
                                                ? `Click to zoom into ${period.label}`
                                                : undefined
                                        }
                                        className={styles.colLabel}
                                        style={{
                                            width: COLUMN_WIDTH,
                                            cursor:
                                                granularity !== 'day'
                                                    ? 'pointer'
                                                    : 'default',
                                            background:
                                                granularity !== 'day'
                                                    ? '#1f2230'
                                                    : '#1b1d24',
                                        }}
                                    >
                                        <span
                                            style={{
                                                fontWeight: 600,
                                                fontSize: 12,
                                            }}
                                        >
                                            {period.label}
                                        </span>
                                        {period.subLabel && (
                                            <span
                                                style={{
                                                    fontSize: 10,
                                                    opacity: 0.5,
                                                }}
                                            >
                                                {period.subLabel}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* ROW LABELS + GRID */}
                <div className={styles.gridBodyRow}>
                    {hasGridRows && (
                        <div
                            className={styles.rowLabelsPane}
                            ref={rowLabelsPaneRef}
                        >
                            <div className={styles.rowLabelsInner}>
                                {displayRows.map((row) => {
                                    const firstItem = firstItemByLane.get(
                                        row.key
                                    );
                                    const rowHeight =
                                        (rowLayout.slotsByRow.get(row.key) ??
                                            1) *
                                            (ITEM_SLOT_HEIGHT + ITEM_SLOT_GAP) -
                                        ITEM_SLOT_GAP +
                                        ITEM_TOP_PAD * 2;
                                    return (
                                        <div
                                            key={row.key}
                                            ref={(el) => {
                                                if (el) {
                                                    rowLabelRefs.current.set(
                                                        row.key,
                                                        el
                                                    );
                                                } else {
                                                    rowLabelRefs.current.delete(
                                                        row.key
                                                    );
                                                }
                                            }}
                                            tabIndex={-1}
                                            className={`${styles.rowLabel} ${
                                                focusedRowKey === row.key
                                                    ? styles.rowLabelFocused
                                                    : ''
                                            }`}
                                            onClick={() =>
                                                handleRowLabelClick(row)
                                            }
                                            title={
                                                firstItem
                                                    ? `Jump to first item: ${firstItem.title}`
                                                    : `${row.label} — no items yet`
                                            }
                                            style={{
                                                height: rowHeight,
                                                boxSizing: 'border-box',
                                            }}
                                        >
                                            <span title={row.label}>
                                                {row.label}
                                            </span>
                                            <small>{row.section}</small>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div
                        className={styles.gridScrollCanvas}
                        ref={scrollContainerRef}
                        onScroll={handleScroll}
                    >
                        <div
                            className={styles.timelineGrid}
                            style={{
                                display: 'grid',
                                gridTemplateColumns:
                                    displayColIndexes.length > 0
                                        ? `repeat(${displayColIndexes.length}, ${COLUMN_WIDTH}px)`
                                        : undefined,
                                gridTemplateRows:
                                    displayRows.length > 0
                                        ? displayRows
                                              .map(
                                                  (row) =>
                                                      `${(rowLayout.slotsByRow.get(row.key) ?? 1) * (ITEM_SLOT_HEIGHT + ITEM_SLOT_GAP) - ITEM_SLOT_GAP + ITEM_TOP_PAD * 2}px`
                                              )
                                              .join(' ')
                                        : undefined,
                                width: 'max-content',
                            }}
                        >
                            {/* DATE CELLS — one row per displayed data lane */}
                            {displayRows.map((row, rowIndex) => (
                                <Fragment key={row.key}>
                                    {displayColIndexes.map(
                                        (colIndex, renderCol) => {
                                            const cellKey = `${colIndex}|${row.key}`;
                                            const cellItems =
                                                itemsByCell.get(cellKey) ?? [];
                                            const isEmptyCell =
                                                cellItems.length === 0;

                                            if (skipEmptyCells && isEmptyCell) {
                                                return null;
                                            }

                                            const hideCellChrome =
                                                hideEmptyCellVisuals &&
                                                isEmptyCell;

                                            const rowHeight =
                                                (rowLayout.slotsByRow.get(
                                                    row.key
                                                ) ?? 1) *
                                                    (ITEM_SLOT_HEIGHT +
                                                        ITEM_SLOT_GAP) -
                                                ITEM_SLOT_GAP +
                                                ITEM_TOP_PAD * 2;
                                            return (
                                                <div
                                                    key={cellKey}
                                                    onClick={() =>
                                                        handleCellClick(
                                                            colIndex,
                                                            row
                                                        )
                                                    }
                                                    onDragOver={(e) =>
                                                        handleDragOverCell(
                                                            e,
                                                            colIndex,
                                                            row.key
                                                        )
                                                    }
                                                    onDragLeave={() =>
                                                        setDropTarget((curr) =>
                                                            curr?.colIndex ===
                                                                colIndex &&
                                                            curr?.rowKey ===
                                                                row.key
                                                                ? null
                                                                : curr
                                                        )
                                                    }
                                                    onDrop={(e) =>
                                                        void handleDropOnCell(
                                                            e,
                                                            colIndex,
                                                            row
                                                        )
                                                    }
                                                    title="Click to add item here"
                                                    className={
                                                        dropTarget?.colIndex ===
                                                            colIndex &&
                                                        dropTarget?.rowKey ===
                                                            row.key
                                                            ? styles.cellDropTarget
                                                            : undefined
                                                    }
                                                    style={{
                                                        gridColumn:
                                                            renderCol + 1,
                                                        gridRow: rowIndex + 1,
                                                        width: COLUMN_WIDTH,
                                                        height: rowHeight,
                                                        position: 'relative',
                                                        borderRight:
                                                            hideCellChrome
                                                                ? '1px solid transparent'
                                                                : '1px solid rgba(255, 255, 255, 0.05)',
                                                        borderBottom:
                                                            hideCellChrome
                                                                ? '1px solid transparent'
                                                                : '1px solid rgba(255, 255, 255, 0.05)',
                                                        cursor: 'pointer',
                                                        boxSizing: 'border-box',
                                                        overflow: 'visible',
                                                    }}
                                                >
                                                    {cellItems.map((ev) => {
                                                        const color =
                                                            EVENT_COLORS[
                                                                ev.eventType
                                                            ] ||
                                                            EVENT_COLORS.milestone;
                                                        const isStart =
                                                            ev.dateOrder >=
                                                                gridPeriodOrders[
                                                                    colIndex
                                                                ].startOrder &&
                                                            ev.dateOrder <
                                                                gridPeriodOrders[
                                                                    colIndex
                                                                ].endOrder;
                                                        const isRange =
                                                            ev.endDateOrder !==
                                                                null &&
                                                            ev.endDateOrder !==
                                                                undefined &&
                                                            ev.endDateOrder !==
                                                                ev.dateOrder;
                                                        if (isRange && !isStart)
                                                            return null;
                                                        const slot =
                                                            rowLayout.slotByItemId.get(
                                                                `${row.key}::${ev.id}`
                                                            ) ?? 0;
                                                        const top =
                                                            ITEM_TOP_PAD +
                                                            slot *
                                                                (ITEM_SLOT_HEIGHT +
                                                                    ITEM_SLOT_GAP);
                                                        const resizing =
                                                            resizeState?.itemId ===
                                                            ev.id
                                                                ? resizeState
                                                                : null;
                                                        const displayStart =
                                                            resizing
                                                                ? resizing.currentStart
                                                                : ev.dateOrder;
                                                        const displayEnd =
                                                            resizing
                                                                ? resizing.currentEnd
                                                                : (ev.endDateOrder ??
                                                                  ev.dateOrder);
                                                        const displayIsRange =
                                                            displayEnd !==
                                                            displayStart;
                                                        const displayStartCol =
                                                            gridPeriodOrders.findIndex(
                                                                (r) =>
                                                                    displayStart >=
                                                                        r.startOrder &&
                                                                    displayStart <
                                                                        r.endOrder
                                                            );
                                                        const displayEndCol =
                                                            gridPeriodOrders.findIndex(
                                                                (r) =>
                                                                    displayEnd >=
                                                                        r.startOrder &&
                                                                    displayEnd <
                                                                        r.endOrder
                                                            );
                                                        const renderStartCol =
                                                            displayStartCol ===
                                                            -1
                                                                ? renderCol
                                                                : displayColIndexes.indexOf(
                                                                      displayStartCol
                                                                  );
                                                        if (
                                                            displayIsRange &&
                                                            renderStartCol !==
                                                                renderCol
                                                        )
                                                            return null;
                                                        const renderEndCol =
                                                            displayEndCol === -1
                                                                ? renderCol
                                                                : displayColIndexes.indexOf(
                                                                      displayEndCol
                                                                  );
                                                        const displaySpanCols =
                                                            displayIsRange &&
                                                            renderEndCol >=
                                                                renderCol
                                                                ? renderEndCol -
                                                                  renderCol +
                                                                  1
                                                                : 1;
                                                        return (
                                                            <button
                                                                key={ev.id}
                                                                draggable={
                                                                    !resizeState
                                                                }
                                                                onDragStart={(
                                                                    e
                                                                ) =>
                                                                    handleDragStartItem(
                                                                        e,
                                                                        ev.id
                                                                    )
                                                                }
                                                                onDragEnd={
                                                                    handleDragEndItem
                                                                }
                                                                className={`${styles.itemCard} ${styles.itemCardMini} ${
                                                                    focusedItemId ===
                                                                    ev.id
                                                                        ? styles.itemCardFocused
                                                                        : ''
                                                                } ${displayIsRange ? styles.itemCardRange : ''} ${
                                                                    dragItemId ===
                                                                    ev.id
                                                                        ? styles.itemCardDragging
                                                                        : ''
                                                                } ${resizing ? styles.itemCardResizing : ''}`}
                                                                title={`${
                                                                    ev.title
                                                                }${
                                                                    ev.inStoryDate
                                                                        ? ` (${ev.inStoryDate})`
                                                                        : ''
                                                                }${
                                                                    ev.endInStoryDate
                                                                        ? ` - ${ev.endInStoryDate}`
                                                                        : ''
                                                                } — ${
                                                                    EVENT_LABELS[
                                                                        ev
                                                                            .eventType
                                                                    ] ||
                                                                    ev.eventType
                                                                }`}
                                                                onClick={(
                                                                    e
                                                                ) => {
                                                                    if (
                                                                        resizeState
                                                                    )
                                                                        return;
                                                                    e.stopPropagation();
                                                                    openPanel({
                                                                        kind: 'item',
                                                                        itemId: ev.id,
                                                                        startEditing: false,
                                                                    });
                                                                }}
                                                                onDoubleClick={(
                                                                    e
                                                                ) => {
                                                                    if (
                                                                        resizeState
                                                                    )
                                                                        return;
                                                                    e.stopPropagation();
                                                                    openPanel({
                                                                        kind: 'item',
                                                                        itemId: ev.id,
                                                                        startEditing: true,
                                                                    });
                                                                }}
                                                                style={{
                                                                    borderLeft: `3px solid ${color}`,
                                                                    width: displayIsRange
                                                                        ? `${Math.max(1, displaySpanCols) * COLUMN_WIDTH - 8}px`
                                                                        : 'calc(100% - 8px)',
                                                                    position:
                                                                        'absolute',
                                                                    zIndex:
                                                                        displayIsRange ||
                                                                        resizing
                                                                            ? 3
                                                                            : 1,
                                                                    top,
                                                                    left: '4px',
                                                                    height: ITEM_SLOT_HEIGHT,
                                                                }}
                                                            >
                                                                <span
                                                                    className={
                                                                        styles.resizeHandleLeft
                                                                    }
                                                                    onMouseDown={(
                                                                        e
                                                                    ) =>
                                                                        beginResize(
                                                                            e,
                                                                            ev,
                                                                            'start'
                                                                        )
                                                                    }
                                                                    onClick={(
                                                                        e
                                                                    ) =>
                                                                        e.stopPropagation()
                                                                    }
                                                                />
                                                                <span
                                                                    className={
                                                                        styles.itemCardLabel
                                                                    }
                                                                >
                                                                    {ev.title}
                                                                </span>
                                                                <span
                                                                    className={
                                                                        styles.resizeHandleRight
                                                                    }
                                                                    onMouseDown={(
                                                                        e
                                                                    ) =>
                                                                        beginResize(
                                                                            e,
                                                                            ev,
                                                                            'end'
                                                                        )
                                                                    }
                                                                    onClick={(
                                                                        e
                                                                    ) =>
                                                                        e.stopPropagation()
                                                                    }
                                                                />
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        }
                                    )}
                                </Fragment>
                            ))}
                        </div>
                    </div>

                    {/* EMPTY STATES */}
                    {visibleRows.length === 0 ? (
                        <div className={styles.gridEmptyState}>
                            <p>No data selected</p>
                            <span>
                                Pick entities in the timeline dock below to
                                build data lanes.
                            </span>
                        </div>
                    ) : displayRows.length === 0 ? (
                        <div className={styles.gridEmptyState}>
                            <p>No lanes with items</p>
                            <span>
                                Turn off “Hide empty lanes” or add items to the
                                selected data.
                            </span>
                        </div>
                    ) : hideEmptyColumns && displayColIndexes.length === 0 ? (
                        <div className={styles.gridEmptyState}>
                            <p>No event columns</p>
                            <span>
                                Turn off “Hide empty columns” to show the full
                                date range.
                            </span>
                        </div>
                    ) : null}
                </div>

                {/* FLOATING ITEM PANEL — view/edit a card, edit a tray draft,
                    or create a new item at a clicked cell */}
                {panelOpen && (
                    <div ref={panelRef} style={{ display: 'contents' }}>
                        <TimelineItemPanel
                            key={panelKey}
                            item={panelItem}
                            draft={panelDraft}
                            createValues={panelCreate}
                            startEditing={
                                panelTarget?.kind === 'item'
                                    ? panelTarget.startEditing
                                    : false
                            }
                            placementHint={
                                panelDraft
                                    ? panelDraft.title.trim() ||
                                      'Untitled Event'
                                    : null
                            }
                            entityOptions={entityOptions}
                            chapterOptions={chapterOptions}
                            onClose={closePanel}
                            onSave={handlePanelSave}
                            onDraftChange={(patch) => {
                                if (panelDraft) {
                                    updateDraft(panelDraft.id, patch);
                                }
                            }}
                            onDiscardDraft={() => {
                                if (panelDraft) discardDraft(panelDraft.id);
                            }}
                            onDelete={handlePanelDelete}
                            onOpenEntity={handlePanelOpenEntity}
                            onOpenChapter={handlePanelOpenChapter}
                        />
                    </div>
                )}
            </div>

            <TimelineBottomDock
                hasAnySelected={hasAnySelected}
                handleToggleAllOrClear={handleToggleAllOrClear}
                openTabsChecked={openTabsChecked}
                setOpenTabsChecked={setOpenTabsChecked}
                timelineFilters={timelineFilters}
                setTimelineFilters={setTimelineFilters}
                tabs={tabs}
                categoryData={categoryData}
                onAddItem={handleAddDraft}
                onAutoDetect={onAutoDetect}
                unassignedItems={[
                    ...items
                        .filter(
                            (item) =>
                                item.eventType === 'story_beat' &&
                                !item.inStoryDate
                        )
                        .map((item) => ({
                            id: `db:${item.id}`,
                            label: item.title?.trim() || 'Untitled Beat',
                        })),
                    ...drafts.map((draft) => ({
                        id: draft.id,
                        label: draft.title.trim() || 'Untitled Beat',
                    })),
                ]}
                selectedDraftId={activeDraftId ?? ''}
                onSelectDraft={(id) => {
                    if (id.startsWith('db:')) {
                        openPanel({
                            kind: 'item',
                            itemId: id.slice(3),
                            startEditing: true,
                        });
                        return;
                    }
                    handleSelectDraft(id);
                }}
                onDiscardDraft={(id) => {
                    if (id.startsWith('db:')) return;
                    discardDraft(id);
                }}
                selectedItems={selectedItems}
                onToggleItem={handleToggleItem}
                onToggleSectionItems={handleToggleSectionItems}
            />
        </div>
    );
}
