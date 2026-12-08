import * as React from 'react';
import { getMentionOnSelectItem } from '@platejs/mention';
import type { TComboboxInputElement } from 'platejs';
import type { PlateElementProps } from 'platejs/react';
import { PlateElement } from 'platejs/react';
import { useProject } from '@/mainview/contexts/ProjectContext';
import {
    InlineCombobox,
    InlineComboboxContent,
    InlineComboboxEmpty,
    InlineComboboxGroup,
    InlineComboboxInput,
    InlineComboboxItem,
} from '../editor/InlineCombobox';

type EntityOption = {
    id: string;
    name: string;
    type:
        'Chapter' | 'Character' | 'Location' | 'Organization' | 'Item' | 'Lore';
};

const onSelectItem = getMentionOnSelectItem();

export function MentionInputElement(
    props: PlateElementProps<TComboboxInputElement>
) {
    const { editor, element } = props;

    const { chapters, characters, locations, organizations, items, lores } =
        useProject();

    const entities = React.useMemo<EntityOption[]>(
        () => [
            ...chapters.map((ch) => ({
                id: ch.id,
                name: ch.title,
                type: 'Chapter' as const,
            })),
            ...characters.map((char) => ({
                id: char.id,
                name: char.name,
                type: 'Character' as const,
            })),
            ...locations.map((loc) => ({
                id: loc.id,
                name: loc.name,
                type: 'Location' as const,
            })),
            ...organizations.map((org) => ({
                id: org.id,
                name: org.name,
                type: 'Organization' as const,
            })),
            ...items.map((item) => ({
                id: item.id,
                name: item.name,
                type: 'Item' as const,
            })),
            ...lores.map((lore) => ({
                id: lore.id,
                name: lore.name,
                type: 'Lore' as const,
            })),
        ],
        [chapters, characters, locations, organizations, items, lores]
    );

    return (
        <PlateElement {...props} as="span">
            <InlineCombobox element={element} trigger="@" showTrigger={false}>
                <InlineComboboxInput />

                <InlineComboboxContent>
                    <InlineComboboxEmpty>No entities found</InlineComboboxEmpty>

                    <InlineComboboxGroup>
                        {entities.map((entity) => (
                            <InlineComboboxItem
                                key={`${entity.type}:${entity.id}`}
                                value={entity.name}
                                onClick={() =>
                                    onSelectItem(
                                        editor,
                                        {
                                            key: `${entity.type}:${entity.id}`,
                                            text: entity.name,
                                        },
                                        ''
                                    )
                                }
                            >
                                <span>{entity.type}</span>
                                {' — '}
                                {entity.name}
                            </InlineComboboxItem>
                        ))}
                    </InlineComboboxGroup>
                </InlineComboboxContent>
            </InlineCombobox>

            {props.children}
        </PlateElement>
    );
}
