import { useCallback, useEffect, useState } from 'react';
import { plotDb } from '@/mainview/services/db';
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

export function usePlotStructure(projectId: string | null | undefined) {
    const [acts, setActs] = useState<StoryAct[]>([]);
    const [sequences, setSequences] = useState<StorySequence[]>([]);
    const [scenes, setScenes] = useState<StoryScene[]>([]);

    const refresh = useCallback(async () => {
        if (!projectId) {
            setActs([]);
            setSequences([]);
            setScenes([]);
            return;
        }
        const [a, s, sc] = await Promise.all([
            plotDb.acts.list(projectId),
            plotDb.sequences.list(projectId),
            plotDb.scenes.list(projectId),
        ]);
        setActs(a ?? []);
        setSequences(s ?? []);
        setScenes(sc ?? []);
    }, [projectId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    return {
        acts,
        sequences,
        scenes,
        setActs,
        setSequences,
        setScenes,
        refresh,
        createAct: (data: NewStoryAct) =>
            plotDb.acts.create(data).then((r) => {
                void refresh();
                return r;
            }),
        updateAct: (
            id: string,
            data: Partial<Omit<StoryAct, 'id' | 'createdAt' | 'updatedAt'>>
        ) =>
            plotDb.acts.update(id, data).then((r) => {
                setActs((p) =>
                    p.map((x) =>
                        x.id === id
                            ? ({ ...x, ...data, ...(r ?? {}) } as StoryAct)
                            : x
                    )
                );
                return r;
            }),
        removeAct: (id: string) =>
            plotDb.acts.remove(id).then(() => {
                setActs((p) => p.filter((x) => x.id !== id));
            }),
        reorderActs: (items: { id: string; orderIndex: number }[]) =>
            plotDb.acts.reorder(items),

        createSequence: (data: NewStorySequence) =>
            plotDb.sequences.create(data).then((r) => {
                void refresh();
                return r;
            }),
        updateSequence: (
            id: string,
            data: Partial<Omit<StorySequence, 'id' | 'createdAt' | 'updatedAt'>>
        ) =>
            plotDb.sequences.update(id, data).then((r) => {
                setSequences((p) =>
                    p.map((x) =>
                        x.id === id
                            ? ({ ...x, ...data, ...(r ?? {}) } as StorySequence)
                            : x
                    )
                );
                return r;
            }),
        removeSequence: (id: string) =>
            plotDb.sequences.remove(id).then(() => {
                setSequences((p) => p.filter((x) => x.id !== id));
            }),
        reorderSequences: (items: { id: string; orderIndex: number }[]) =>
            plotDb.sequences.reorder(items),

        createScene: (data: NewStoryScene) =>
            plotDb.scenes.create(data).then((r) => {
                void refresh();
                return r;
            }),
        updateScene: (
            id: string,
            data: Partial<Omit<StoryScene, 'id' | 'createdAt' | 'updatedAt'>>
        ) =>
            plotDb.scenes.update(id, data).then((r) => {
                setScenes((p) =>
                    p.map((x) =>
                        x.id === id
                            ? ({ ...x, ...data, ...(r ?? {}) } as StoryScene)
                            : x
                    )
                );
                return r;
            }),
        removeScene: (id: string) =>
            plotDb.scenes.remove(id).then(() => {
                setScenes((p) => p.filter((x) => x.id !== id));
            }),
        reorderScenes: (items: { id: string; orderIndex: number }[]) =>
            plotDb.scenes.reorder(items),
        moveScene: (
            id: string,
            data: {
                sequenceId?: string | null;
                chapterId?: string | null;
                actId?: string | null;
                orderIndex?: number;
            }
        ) =>
            plotDb.scenes.move(id, data).then(() => {
                void refresh();
            }),
    };
}
