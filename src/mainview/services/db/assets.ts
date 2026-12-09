import { db } from './client';
import type { Asset, NewAsset } from '@/shared/types';

type AssetPatch = Partial<Omit<Asset, 'id' | 'createdAt' | 'updatedAt'>>;
type UpdateArg = string | { id: string; data: AssetPatch };

function updateArgs(idOrPayload: UpdateArg, data?: AssetPatch) {
    return typeof idOrPayload === 'string'
        ? { id: idOrPayload, data: data ?? {} }
        : idOrPayload;
}

export const assetsDb = {
    list(projectId: string): Promise<Asset[]> {
        return db()['db:get-assets'](projectId);
    },
    get(id: string): Promise<Asset | undefined> {
        return db()['db:get-asset'](id);
    },
    create(data: NewAsset): Promise<Asset> {
        return db()['db:create-asset'](data);
    },
    update(
        idOrPayload: UpdateArg,
        data?: AssetPatch
    ): Promise<Asset | undefined> {
        return db()['db:update-asset'](updateArgs(idOrPayload, data) as any);
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-asset'](id);
    },
};
