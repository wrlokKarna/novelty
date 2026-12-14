import type { CompendiumCategory } from '../../shared/types/project/compendium';
import type { StoryBeatFieldType } from '../../shared/types/project/manuscript';

export const BEAT_FIELD_TYPE_BY_CATEGORY: Record<
    CompendiumCategory,
    StoryBeatFieldType
> = {
    character: 'characterField',
    location: 'locationField',
    organization: 'organizationField',
    item: 'itemField',
    lore: 'loreField',
};

export const BEAT_FIELD_TYPE_OPTIONS: {
    value: StoryBeatFieldType;
    label: string;
}[] = [
    { value: 'characterField', label: 'Character fields' },
    { value: 'locationField', label: 'Location fields' },
    { value: 'organizationField', label: 'Organization fields' },
    { value: 'itemField', label: 'Item fields' },
    { value: 'loreField', label: 'Lore fields' },
];
