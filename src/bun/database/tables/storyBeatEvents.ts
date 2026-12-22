import { and, asc, eq } from 'drizzle-orm';
import type { SQLiteDB } from '@/shared/types/db';
import type { CompendiumCategory } from '@/shared/types/project/compendium';
import type {
    NewStoryBeatEvent,
    StoryBeatEvent,
} from '@/shared/types/project/manuscript';
import { storyBeatEvents } from '../../../shared/schema';

function parseEvent(row: Record<string, unknown>): StoryBeatEvent {
    let value: unknown = null;
    const raw = row.value as string | null;
    if (raw != null && raw !== '') {
        try {
            value = JSON.parse(raw);
        } catch {
            value = raw;
        }
    }

    return {
        id: row.id as string,
        projectId: row.projectId as string,
        beatId: row.beatId as string,
        category: row.category as CompendiumCategory,
        entryId: row.entryId as string,
        fieldName: row.fieldName as string,
        fieldType: (row.fieldType as string | null) ?? null,
        value,
        timestamp: row.timestamp as string,
        dateOrder: (row.dateOrder as number) ?? 0,
        createdAt: row.createdAt as Date,
        updatedAt: row.updatedAt as Date,
    };
}

export async function getEventsByProject(
    db: SQLiteDB,
    projectId: string
): Promise<StoryBeatEvent[]> {
    const rows = await db
        .select()
        .from(storyBeatEvents)
        .where(eq(storyBeatEvents.projectId, projectId))
        .orderBy(
            asc(storyBeatEvents.dateOrder),
            asc(storyBeatEvents.createdAt)
        );
    return rows.map((r) => parseEvent(r as Record<string, unknown>));
}

export async function getEventsByBeat(
    db: SQLiteDB,
    beatId: string
): Promise<StoryBeatEvent[]> {
    const rows = await db
        .select()
        .from(storyBeatEvents)
        .where(eq(storyBeatEvents.beatId, beatId))
        .orderBy(
            asc(storyBeatEvents.dateOrder),
            asc(storyBeatEvents.createdAt)
        );
    return rows.map((r) => parseEvent(r as Record<string, unknown>));
}

export async function getEventsByEntry(
    db: SQLiteDB,
    projectId: string,
    category: CompendiumCategory,
    entryId: string
): Promise<StoryBeatEvent[]> {
    const rows = await db
        .select()
        .from(storyBeatEvents)
        .where(
            and(
                eq(storyBeatEvents.projectId, projectId),
                eq(storyBeatEvents.category, category),
                eq(storyBeatEvents.entryId, entryId)
            )
        )
        .orderBy(
            asc(storyBeatEvents.dateOrder),
            asc(storyBeatEvents.createdAt)
        );
    return rows.map((r) => parseEvent(r as Record<string, unknown>));
}

export async function createEvent(
    db: SQLiteDB,
    event: NewStoryBeatEvent
): Promise<StoryBeatEvent> {
    const now = new Date();
    const value = {
        ...event,
        fieldType: event.fieldType ?? null,
        value: event.value === undefined ? null : JSON.stringify(event.value),
        dateOrder: event.dateOrder ?? 0,
        createdAt: now,
        updatedAt: now,
    };

    await db.insert(storyBeatEvents).values(value as any);
    return parseEvent({
        ...value,
        createdAt: now,
        updatedAt: now,
    } as unknown as Record<string, unknown>);
}

export async function updateEvent(
    db: SQLiteDB,
    id: string,
    data: Partial<NewStoryBeatEvent>
): Promise<StoryBeatEvent | undefined> {
    const updateData: Record<string, unknown> = { updatedAt: new Date() };

    if (data.beatId !== undefined) updateData.beatId = data.beatId;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.entryId !== undefined) updateData.entryId = data.entryId;
    if (data.fieldName !== undefined) updateData.fieldName = data.fieldName;
    if (data.fieldType !== undefined) updateData.fieldType = data.fieldType;
    if (data.timestamp !== undefined) updateData.timestamp = data.timestamp;
    if (data.dateOrder !== undefined) updateData.dateOrder = data.dateOrder;
    if (data.value !== undefined)
        updateData.value =
            data.value === null ? null : JSON.stringify(data.value);

    if (Object.keys(updateData).length === 1) {
        const rows = await db
            .select()
            .from(storyBeatEvents)
            .where(eq(storyBeatEvents.id, id));
        return rows[0]
            ? parseEvent(rows[0] as Record<string, unknown>)
            : undefined;
    }

    await db
        .update(storyBeatEvents)
        .set(updateData as any)
        .where(eq(storyBeatEvents.id, id));

    const rows = await db
        .select()
        .from(storyBeatEvents)
        .where(eq(storyBeatEvents.id, id));
    return rows[0] ? parseEvent(rows[0] as Record<string, unknown>) : undefined;
}

export async function deleteEvent(db: SQLiteDB, id: string): Promise<void> {
    await db.delete(storyBeatEvents).where(eq(storyBeatEvents.id, id));
}

export async function deleteEventsByBeat(
    db: SQLiteDB,
    beatId: string
): Promise<void> {
    await db.delete(storyBeatEvents).where(eq(storyBeatEvents.beatId, beatId));
}
