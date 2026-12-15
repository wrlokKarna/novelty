import type {
    NewStoryBeat,
    StoryBeat,
} from '@/shared/types/project/manuscript';
import { db } from './client';

type BeatPatch = Partial<Omit<StoryBeat, 'id' | 'createdAt' | 'updatedAt'>>;
type UpdateArg = string | { id: string; data: BeatPatch };

function updateArgs(idOrPayload: UpdateArg, data?: BeatPatch) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const beatsDb = {
    list(projectId: string): Promise<StoryBeat[]> {
        return db()['db:get-story-beats'](projectId);
    },
    get(id: string): Promise<StoryBeat | undefined> {
        return db()['db:get-story-beat'](id);
    },
    create(data: NewStoryBeat): Promise<StoryBeat> {
        return db()['db:create-story-beat'](data);
    },
    update(
        idOrPayload: UpdateArg,
        data?: BeatPatch
    ): Promise<StoryBeat | undefined> {
        return db()['db:update-story-beat'](
            updateArgs(idOrPayload, data) as any
        );
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-story-beat'](id);
    },
    autoGenerate(projectId: string): Promise<number> {
        return db()['db:auto-generate-story-beats'](projectId);
    },
};
