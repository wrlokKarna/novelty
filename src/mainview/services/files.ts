import { getRPC } from '@/mainview/contexts/RPCContext';

export const filesService = {
    readContent(path: string): Promise<string | null> {
        return getRPC().request['file:read-content'](path);
    },
};
