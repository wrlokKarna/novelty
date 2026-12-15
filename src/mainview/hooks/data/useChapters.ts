import { useCallback, useEffect, useState } from 'react';
import { chaptersDb } from '@/mainview/services/db';
import type { Chapter, NewChapter } from '@/shared/types/project';

export function useChapters(projectId: string | null | undefined) {
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [loading, setLoading] = useState(false);

    const refresh = useCallback(async () => {
        if (!projectId) {
            setChapters([]);
            return [];
        }
        setLoading(true);
        try {
            const result = await chaptersDb.list(projectId);
            const next = result ?? [];
            setChapters(next);
            return next;
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const create = useCallback(async (data: NewChapter) => {
        const created = await chaptersDb.create(data);
        setChapters((prev) =>
            [...prev, created].sort((a, b) => a.orderIndex - b.orderIndex)
        );
        return created;
    }, []);

    const update = useCallback(
        async (
            id: string,
            data: Partial<Omit<Chapter, 'id' | 'createdAt' | 'updatedAt'>>
        ) => {
            const updated = await chaptersDb.update(id, data);
            setChapters((prev) =>
                prev.map((c) =>
                    c.id === id
                        ? ({ ...c, ...data, ...(updated ?? {}) } as Chapter)
                        : c
                )
            );
            return updated;
        },
        []
    );

    const remove = useCallback(async (id: string) => {
        await chaptersDb.remove(id);
        setChapters((prev) => prev.filter((c) => c.id !== id));
    }, []);

    return { chapters, setChapters, loading, refresh, create, update, remove };
}
