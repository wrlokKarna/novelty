import { db } from './client';
import type {
    ChapterPlotThread,
    NewPlotThread,
    PlotThread,
} from '@/shared/types/project/manuscript';

export type ChapterThreadLink = {
    plotThreadId: string;
    intensity: number;
};

type ThreadPatch = Partial<Omit<PlotThread, 'id' | 'createdAt' | 'updatedAt'>>;
type UpdateArg = string | { id: string; data: ThreadPatch };

function updateArgs(idOrPayload: UpdateArg, data?: ThreadPatch) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const threadsDb = {
    list(projectId: string): Promise<PlotThread[]> {
        return db()['db:get-plot-threads'](projectId);
    },
    get(id: string): Promise<PlotThread | undefined> {
        return db()['db:get-plot-thread'](id);
    },
    create(data: NewPlotThread): Promise<PlotThread> {
        return db()['db:create-plot-thread'](data);
    },
    update(
        idOrPayload: UpdateArg,
        data?: ThreadPatch
    ): Promise<PlotThread | undefined> {
        return db()['db:update-plot-thread'](
            updateArgs(idOrPayload, data) as any
        );
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-plot-thread'](id);
    },
    getForChapter(chapterId: string): Promise<ChapterPlotThread[]> {
        return db()['db:get-chapter-plot-threads'](chapterId);
    },
    setForChapter(
        chapterId: string,
        threads: ChapterThreadLink[]
    ): Promise<void> {
        return db()['db:set-chapter-plot-threads']({ chapterId, threads });
    },
};
