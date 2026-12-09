import { db } from './client';
import type { Chapter, NewChapter } from '@/shared/types/project';

type ChapterPatch = Partial<Omit<Chapter, 'id' | 'createdAt' | 'updatedAt'>>;

export const chaptersDb = {
    list(projectId: string): Promise<Chapter[]> {
        return db()['db:get-chapters'](projectId);
    },
    get(id: string): Promise<Chapter | undefined> {
        return db()['db:get-chapter'](id);
    },
    create(data: NewChapter): Promise<Chapter> {
        return db()['db:create-chapter'](data);
    },
    update(
        idOrPayload: string | { id: string; data: ChapterPatch },
        data?: ChapterPatch
    ): Promise<Chapter | undefined> {
        const payload =
            typeof idOrPayload === 'string'
                ? { id: idOrPayload, data: data ?? {} }
                : idOrPayload;
        return db()['db:update-chapter'](payload as any);
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-chapter'](id);
    },
};
