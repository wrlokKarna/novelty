import { db } from './client';
import type { Inspiration, NewInspiration } from '@/shared/types/project';

type InspirationPatch = Partial<
    Omit<Inspiration, 'id' | 'createdAt' | 'updatedAt'>
>;
type UpdateArg = string | { id: string; data: InspirationPatch };

function updateArgs(idOrPayload: UpdateArg, data?: InspirationPatch) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const inspirationsDb = {
    list(projectId: string): Promise<Inspiration[]> {
        return db()['db:get-inspirations'](projectId);
    },
    create(data: NewInspiration): Promise<Inspiration> {
        return db()['db:create-inspiration'](data);
    },
    update(
        idOrPayload: UpdateArg,
        data?: InspirationPatch
    ): Promise<Inspiration | undefined> {
        return db()['db:update-inspiration'](
            updateArgs(idOrPayload, data) as any
        );
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-inspiration'](id);
    },
};
