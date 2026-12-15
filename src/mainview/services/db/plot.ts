import type {
    NewStoryAct,
    NewStorySequence,
    StoryAct,
    StorySequence,
} from '@/shared/types';
import type {
    NewStoryScene,
    StoryScene,
} from '@/shared/types/project/manuscript';
import { db } from './client';

type UpdateArg<T> = string | { id: string; data: Partial<T> };

function updateArgs<T>(idOrPayload: UpdateArg<T>, data?: Partial<T>) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const plotDb = {
    acts: {
        list(projectId: string): Promise<StoryAct[]> {
            return db()['db:get-story-acts'](projectId);
        },
        get(id: string): Promise<StoryAct | undefined> {
            return db()['db:get-story-act'](id);
        },
        create(data: NewStoryAct): Promise<StoryAct> {
            return db()['db:create-story-act'](data);
        },
        update(
            idOrPayload: UpdateArg<StoryAct>,
            data?: Partial<StoryAct>
        ): Promise<StoryAct | undefined> {
            return db()['db:update-story-act'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-story-act'](id);
        },
        reorder(items: { id: string; orderIndex: number }[]): Promise<void> {
            return db()['db:reorder-acts'](items);
        },
    },
    sequences: {
        list(projectId: string): Promise<StorySequence[]> {
            return db()['db:get-story-sequences'](projectId);
        },
        listByChapter(chapterId: string): Promise<StorySequence[]> {
            return db()['db:get-sequences-by-chapter'](chapterId);
        },
        get(id: string): Promise<StorySequence | undefined> {
            return db()['db:get-story-sequence'](id);
        },
        create(data: NewStorySequence): Promise<StorySequence> {
            return db()['db:create-story-sequence'](data);
        },
        update(
            idOrPayload: UpdateArg<StorySequence>,
            data?: Partial<StorySequence>
        ): Promise<StorySequence | undefined> {
            return db()['db:update-story-sequence'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-story-sequence'](id);
        },
        reorder(items: { id: string; orderIndex: number }[]): Promise<void> {
            return db()['db:reorder-sequences'](items);
        },
    },
    scenes: {
        list(projectId: string): Promise<StoryScene[]> {
            return db()['db:get-story-scenes'](projectId);
        },
        listByChapter(chapterId: string): Promise<StoryScene[]> {
            return db()['db:get-scenes-by-chapter'](chapterId);
        },
        get(id: string): Promise<StoryScene | undefined> {
            return db()['db:get-story-scene'](id);
        },
        create(data: NewStoryScene): Promise<StoryScene> {
            return db()['db:create-story-scene'](data);
        },
        update(
            idOrPayload: UpdateArg<StoryScene>,
            data?: Partial<StoryScene>
        ): Promise<StoryScene | undefined> {
            return db()['db:update-story-scene'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-story-scene'](id);
        },
        reorder(items: { id: string; orderIndex: number }[]): Promise<void> {
            return db()['db:reorder-scenes'](items);
        },
        move(
            idOrPayload:
                | string
                | {
                      id: string;
                      data: {
                          sequenceId?: string | null;
                          chapterId?: string | null;
                          actId?: string | null;
                          orderIndex?: number;
                      };
                  },
            data?: {
                sequenceId?: string | null;
                chapterId?: string | null;
                actId?: string | null;
                orderIndex?: number;
            }
        ): Promise<StoryScene | undefined> {
            const payload =
                typeof idOrPayload === 'string'
                    ? { id: idOrPayload, data: data ?? {} }
                    : idOrPayload;
            return db()['db:move-scene'](payload as any);
        },
    },
};
