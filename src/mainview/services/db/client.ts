import { getRPC } from '@/mainview/contexts/RPCContext';

export function db() {
    return getRPC().request;
}

export type DB = ReturnType<typeof db>;
