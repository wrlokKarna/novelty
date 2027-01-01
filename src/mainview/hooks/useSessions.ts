import { useCallback, useEffect, useMemo, useState } from 'react';
import { sessionsDb } from '@/mainview/services/db';
import type { ChatSession, NewChatSession } from '../../shared/types/ai';

interface UseSessionsReturn {
    sessions: ChatSession[];
    sortDescActiveSessions: ChatSession[];
    sessionsLoading: boolean;
    setSessions: React.Dispatch<React.SetStateAction<ChatSession[]>>;
    activeSessionId: string | null;
    setActiveSessionId: (id: string | null) => void;
    activeSessions: ChatSession[];
    archivedSessions: ChatSession[];
    createSession: (title?: string) => Promise<ChatSession>;
    renameSession: (id: string, title: string) => Promise<void>;
    archiveSession: (id: string) => Promise<void>;
    unarchiveSession: (id: string) => Promise<void>;
    deleteSession: (id: string) => Promise<void>;
    updateSession: (id: string, totalTokens: number) => Promise<void>;
}

export function useSessions(projectId?: string | null): UseSessionsReturn {
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [sessionsLoading, setSessionsLoading] = useState(true);
    const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

    const loadSessions = useCallback(async () => {
        try {
            const result = await sessionsDb.list(projectId ?? undefined);
            setSessions(result || []);
        } catch (e) {
            console.error('Failed to load sessions:', e);
        } finally {
            setSessionsLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        loadSessions();
    }, [loadSessions]);

    const activeSessions = useMemo(
        () => sessions.filter((s) => !s.isArchived),
        [sessions]
    );

    const archivedSessions = useMemo(
        () =>
            [...sessions]
                .filter((s) => s.isArchived)
                .sort(
                    (a, b) =>
                        new Date(b.updatedAt).getTime() -
                        new Date(a.updatedAt).getTime()
                ),
        [sessions]
    );

    const sortDescActiveSessions = useMemo(
        () =>
            [...activeSessions].sort(
                (a, b) =>
                    new Date(b.updatedAt).getTime() -
                    new Date(a.updatedAt).getTime()
            ),
        [activeSessions, sessions]
    );

    const createSession = useCallback(
        async (title?: string): Promise<ChatSession> => {
            const newSession: NewChatSession = {
                id: crypto.randomUUID(),
                projectId: projectId ?? null,
                title: title || 'New Chat',
                isArchived: false,
                isManuallyNamed: false,
                totalTokens: 0,
            };
            const created = await sessionsDb.create(newSession);
            setSessions((prev) => [...prev, created]);

            return created;
        },
        [projectId]
    );

    const archiveSession = useCallback(async (id: string) => {
        await sessionsDb.update(id, {
            isArchived: true,
        } as Partial<NewChatSession>);
        setSessions((prev) =>
            prev.map((s) => (s.id === id ? { ...s, isArchived: true } : s))
        );
    }, []);

    const unarchiveSession = useCallback(async (id: string) => {
        await sessionsDb.update(id, {
            isArchived: false,
        } as Partial<NewChatSession>);
        setSessions((prev) =>
            prev.map((s) => (s.id === id ? { ...s, isArchived: false } : s))
        );
    }, []);

    const renameSession = useCallback(async (id: string, title: string) => {
        await sessionsDb.update(id, {
            title,
            isManuallyNamed: true,
        } as Partial<NewChatSession>);
        setSessions((prev) =>
            prev.map((s) =>
                s.id === id ? { ...s, title, isManuallyNamed: true } : s
            )
        );
    }, []);

    const deleteSession = useCallback(async (id: string) => {
        await sessionsDb.remove(id);
        setSessions((prev) => prev.filter((s) => s.id !== id));
        setActiveSessionId((prev) => (prev === id ? null : prev));
    }, []);

    const updateSession = useCallback(
        async (id: string, totalTokens: number) => {
            await sessionsDb.update(id, {
                totalTokens,
            } as Partial<NewChatSession>);
            setSessions((prev) =>
                prev.map((s) => (s.id === id ? { ...s, totalTokens } : s))
            );
            console.log(sessions);
        },
        []
    );

    return {
        sessions,
        sortDescActiveSessions,
        sessionsLoading,
        setSessions,
        activeSessionId,
        setActiveSessionId,
        activeSessions,
        archivedSessions,
        createSession,
        renameSession,
        archiveSession,
        unarchiveSession,
        deleteSession,
        updateSession,
    };
}
