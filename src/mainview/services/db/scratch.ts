import { db } from './client';

export const scratchDb = {
    get(projectId: string): Promise<string | null> {
        return db()['db:get-scratch'](projectId);
    },
    save(projectId: string, content: string): Promise<void> {
        return db()['db:save-scratch']({ projectId, content });
    },
};
