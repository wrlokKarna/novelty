import type { CompendiumCategory } from '@/shared/types/project/compendium';
import type {
    EntityTemplate,
    FieldDefinition,
    ResolvedTemplateInfo,
    TemplateLayout,
} from '@/shared/types/project/templates';
import type {
    SeriesTemplate,
    SeriesTemplateInput,
} from '@/shared/types/series';
import { db } from './client';

type TemplateTarget = {
    projectId: string;
    baseType: CompendiumCategory;
};

type SaveTemplateInput = TemplateTarget & {
    customFields?: FieldDefinition[];
    layout?: TemplateLayout | null;
};

export const templatesDb = {
    get(target: TemplateTarget): Promise<EntityTemplate | undefined> {
        return db()['db:get-template'](target);
    },
    getResolved(target: TemplateTarget): Promise<ResolvedTemplateInfo> {
        return db()['db:get-resolved-template'](target);
    },
    save(input: SaveTemplateInput): Promise<EntityTemplate> {
        return db()['db:save-template'](input);
    },
    listSeries(seriesId: string): Promise<SeriesTemplate[]> {
        return db()['db:list-series-templates']({ seriesId });
    },
    upsertSeries(input: SeriesTemplateInput): Promise<SeriesTemplate> {
        return db()['db:upsert-series-template'](input);
    },
    removeSeries(
        seriesId: string,
        baseType: CompendiumCategory
    ): Promise<void> {
        return db()['db:delete-series-template']({ seriesId, baseType });
    },
};
