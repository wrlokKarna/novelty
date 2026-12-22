import type { CompendiumCategory } from '@/shared/types/project/compendium';
import type {
    NewStoryBeatEvent,
    StoryBeatEvent,
} from '@/shared/types/project/manuscript';
import { db } from './client';

type EventPatch = Partial<
    Omit<StoryBeatEvent, 'id' | 'createdAt' | 'updatedAt'>
>;
type UpdateArg = string | { id: string; data: EventPatch };

function updateArgs(idOrPayload: UpdateArg, data?: EventPatch) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const beatEventsDb = {
    listByProject(projectId: string): Promise<StoryBeatEvent[]> {
        return db()['db:get-story-beat-events-by-project'](projectId);
    },
    listByBeat(beatId: string): Promise<StoryBeatEvent[]> {
        return db()['db:get-story-beat-events-by-beat'](beatId);
    },
    listByEntry(
        projectId: string,
        category: CompendiumCategory,
        entryId: string
    ): Promise<StoryBeatEvent[]> {
        return db()['db:get-story-beat-events-by-entry']({
            projectId,
            category,
            entryId,
        });
    },
    create(data: NewStoryBeatEvent): Promise<StoryBeatEvent> {
        return db()['db:create-story-beat-event'](data);
    },
    update(
        idOrPayload: UpdateArg,
        data?: EventPatch
    ): Promise<StoryBeatEvent | undefined> {
        return db()['db:update-story-beat-event'](
            updateArgs(idOrPayload, data) as any
        );
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-story-beat-event'](id);
    },
};
