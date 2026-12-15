import { useCallback, useEffect, useState } from 'react';
import { beatsDb, threadsDb } from '@/mainview/services/db';
import type {
    ChapterPlotThread,
    NewPlotThread,
    NewStoryBeat,
    PlotThread,
    StoryBeat,
} from '@/shared/types/project/manuscript';

export function useThreads(projectId: string | null | undefined) {
    const [threads, setThreads] = useState<PlotThread[]>([]);
    const refresh = useCallback(async () => {
        if (!projectId) {
            setThreads([]);
            return [];
        }
        const next = await threadsDb.list(projectId);
        setThreads(next ?? []);
        return next ?? [];
    }, [projectId]);
    useEffect(() => {
        void refresh();
    }, [refresh]);
    const create = useCallback(async (data: NewPlotThread) => {
        const t = await threadsDb.create(data);
        setThreads((p) => [...p, t]);
        return t;
    }, []);
    const update = useCallback(
        async (
            id: string,
            data: Partial<Omit<PlotThread, 'id' | 'createdAt' | 'updatedAt'>>
        ) => {
            const t = await threadsDb.update(id, data);
            setThreads((p) =>
                p.map((x) =>
                    x.id === id
                        ? ({ ...x, ...data, ...(t ?? {}) } as PlotThread)
                        : x
                )
            );
            return t;
        },
        []
    );
    const remove = useCallback(async (id: string) => {
        await threadsDb.remove(id);
        setThreads((p) => p.filter((x) => x.id !== id));
    }, []);
    return { threads, setThreads, refresh, create, update, remove };
}

export function useChapterThreads(chapterId: string | null | undefined) {
    const [chapterThreads, setChapterThreads] = useState<ChapterPlotThread[]>(
        []
    );
    const refresh = useCallback(async () => {
        if (!chapterId) {
            setChapterThreads([]);
            return [];
        }
        const next = await threadsDb.getForChapter(chapterId);
        setChapterThreads(next ?? []);
        return next ?? [];
    }, [chapterId]);
    useEffect(() => {
        void refresh();
    }, [refresh]);
    const save = useCallback(
        async (threads: { plotThreadId: string; intensity: number }[]) => {
            if (!chapterId) return;
            await threadsDb.setForChapter(chapterId, threads);
            await refresh();
        },
        [chapterId, refresh]
    );
    return { chapterThreads, setChapterThreads, refresh, save };
}

export function useBeats(projectId: string | null | undefined) {
    const [beats, setBeats] = useState<StoryBeat[]>([]);
    const refresh = useCallback(async () => {
        if (!projectId) {
            setBeats([]);
            return [];
        }
        const next = await beatsDb.list(projectId);
        setBeats(
            (next ?? []).filter(
                (b) => b.eventType === 'story_beat' || !!b.beatType
            )
        );
        return next ?? [];
    }, [projectId]);
    useEffect(() => {
        void refresh();
    }, [refresh]);
    const create = useCallback(async (data: NewStoryBeat) => {
        const b = await beatsDb.create(data);
        setBeats((p) => [...p, b]);
        return b;
    }, []);
    const update = useCallback(
        async (
            id: string,
            data: Partial<Omit<StoryBeat, 'id' | 'createdAt' | 'updatedAt'>>
        ) => {
            const b = await beatsDb.update(id, data);
            setBeats((p) =>
                p.map((x) =>
                    x.id === id
                        ? ({ ...x, ...data, ...(b ?? {}) } as StoryBeat)
                        : x
                )
            );
            return b;
        },
        []
    );
    const remove = useCallback(async (id: string) => {
        await beatsDb.remove(id);
        setBeats((p) => p.filter((x) => x.id !== id));
    }, []);
    return { beats, setBeats, refresh, create, update, remove };
}
