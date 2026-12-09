import { db } from './client';
import type {
    Character,
    LoreEntry,
    NewCharacter,
    NewLoreEntry,
    NewOrganization,
    Organization,
} from '@/shared/types/project/compendium';
import type { Item, Location, NewItem, NewLocation } from '@/shared/types';

type Patch<T> = Partial<Omit<T, 'id' | 'createdAt' | 'updatedAt'>>;
type UpdateArg<T> = string | { id: string; data: Patch<T> };

function updateArgs<T>(idOrPayload: UpdateArg<T>, data?: Patch<T>) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const compendiumDb = {
    characters: {
        list(projectId: string): Promise<Character[]> {
            return db()['db:get-characters'](projectId);
        },
        get(id: string): Promise<Character | undefined> {
            return db()['db:get-character'](id);
        },
        create(data: NewCharacter): Promise<Character> {
            return db()['db:create-character'](data);
        },
        update(
            idOrPayload: UpdateArg<Character>,
            data?: Patch<Character>
        ): Promise<Character | undefined> {
            return db()['db:update-character'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-character'](id);
        },
    },
    locations: {
        list(projectId: string): Promise<Location[]> {
            return db()['db:get-locations'](projectId);
        },
        get(id: string): Promise<Location | undefined> {
            return db()['db:get-location'](id);
        },
        create(data: NewLocation): Promise<Location> {
            return db()['db:create-location'](data);
        },
        update(
            idOrPayload: UpdateArg<Location>,
            data?: Patch<Location>
        ): Promise<Location | undefined> {
            return db()['db:update-location'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-location'](id);
        },
    },
    organizations: {
        list(projectId: string): Promise<Organization[]> {
            return db()['db:get-organizations'](projectId);
        },
        get(id: string): Promise<Organization | undefined> {
            return db()['db:get-organization'](id);
        },
        create(data: NewOrganization): Promise<Organization> {
            return db()['db:create-organization'](data);
        },
        update(
            idOrPayload: UpdateArg<Organization>,
            data?: Patch<Organization>
        ): Promise<Organization | undefined> {
            return db()['db:update-organization'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-organization'](id);
        },
    },
    items: {
        list(projectId: string): Promise<Item[]> {
            return db()['db:get-items'](projectId);
        },
        get(id: string): Promise<Item | undefined> {
            return db()['db:get-item'](id);
        },
        create(data: NewItem): Promise<Item> {
            return db()['db:create-item'](data);
        },
        update(
            idOrPayload: UpdateArg<Item>,
            data?: Patch<Item>
        ): Promise<Item | undefined> {
            return db()['db:update-item'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-item'](id);
        },
    },
    lore: {
        list(projectId: string): Promise<LoreEntry[]> {
            return db()['db:get-lore-entries'](projectId);
        },
        get(id: string): Promise<LoreEntry | undefined> {
            return db()['db:get-lore-entry'](id);
        },
        create(data: NewLoreEntry): Promise<LoreEntry> {
            return db()['db:create-lore-entry'](data);
        },
        update(
            idOrPayload: UpdateArg<LoreEntry>,
            data?: Patch<LoreEntry>
        ): Promise<LoreEntry | undefined> {
            return db()['db:update-lore-entry'](
                updateArgs(idOrPayload, data) as any
            );
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-lore-entry'](id);
        },
    },
};
