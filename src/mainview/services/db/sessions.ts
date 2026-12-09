import { db } from './client';
import type {
    ChatMessage,
    ChatSession,
    NewChatMessage,
    NewChatSession,
} from '@/shared/types/ai';

type SessionPatch = Partial<NewChatSession>;
type SessionUpdateArg = string | { id: string; data: SessionPatch };
type MessagePatch = Partial<NewChatMessage>;
type MessageUpdateArg = string | { id: string; data: MessagePatch };

function updateArgs<T extends { id: string; data: unknown }>(
    idOrPayload: string | T,
    data?: T['data']
) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const sessionsDb = {
    list(projectId?: string): Promise<ChatSession[]> {
        return projectId
            ? db()['db:get-sessions-by-project'](projectId)
            : db()['db:get-sessions']();
    },
    get(id: string): Promise<ChatSession | undefined> {
        return db()['db:get-session'](id);
    },
    create(data: NewChatSession): Promise<ChatSession> {
        return db()['db:create-session'](data);
    },
    update(
        idOrPayload: SessionUpdateArg,
        data?: SessionPatch
    ): Promise<ChatSession | undefined> {
        return db()['db:update-session'](
            updateArgs(idOrPayload, data) as any
        );
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-session'](id);
    },
};

export const messagesDb = {
    list(sessionId: string): Promise<ChatMessage[]> {
        return db()['db:get-messages'](sessionId);
    },
    create(data: NewChatMessage): Promise<ChatMessage> {
        return db()['db:create-message'](data);
    },
    update(
        idOrPayload: MessageUpdateArg,
        data?: MessagePatch
    ): Promise<ChatMessage | undefined> {
        return db()['db:update-message'](
            updateArgs(idOrPayload, data) as any
        );
    },
};
