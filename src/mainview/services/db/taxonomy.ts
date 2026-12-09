import { db } from './client';
import type { Genre, Tag, Theme } from '@/shared/types/project';

export type TaxonomyInput = { name: string; isGlobal?: boolean };

export const taxonomyDb = {
    genres: {
        list(): Promise<Genre[]> {
            return db()['db:get-genres']();
        },
        create(data: TaxonomyInput): Promise<Genre> {
            return db()['db:create-genre'](data);
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-genre'](id);
        },
    },
    tags: {
        list(): Promise<Tag[]> {
            return db()['db:get-tags']();
        },
        create(data: TaxonomyInput): Promise<Tag> {
            return db()['db:create-tag'](data);
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-tag'](id);
        },
    },
    themes: {
        list(): Promise<Theme[]> {
            return db()['db:get-themes']();
        },
        create(data: TaxonomyInput): Promise<Theme> {
            return db()['db:create-theme'](data);
        },
        remove(id: string): Promise<void> {
            return db()['db:delete-theme'](id);
        },
    },
};
