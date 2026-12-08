import * as React from 'react';
import { getMentionOnSelectItem } from '@platejs/mention';
import type { TComboboxInputElement, TMentionElement } from 'platejs';
import type { PlateElementProps } from 'platejs/react';
import { PlateElement, useFocused, useSelected } from 'platejs/react';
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
    type: string;
};

const onSelectItem = getMentionOnSelectItem();

export function MentionElement(props: PlateElementProps<TMentionElement>) {
    const { element } = props;

    const selected = useSelected();
    const focused = useFocused();

    return (
        <PlateElement
            {...props}
            as="span"
            attributes={{
                ...props.attributes,
                contentEditable: false,
            }}
            className={`mention ${selected && focused ? 'selected' : ''}`}
        >
            @{element.value}
            {props.children}
        </PlateElement>
    );
}

export function MentionInputElement(
    props: PlateElementProps<TComboboxInputElement>
) {
    const { editor, element } = props;
    const { characters, locations, organizations, items, lores, chapters } =
        useProject();

    const [search, setSearch] = React.useState('');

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
                type: 'Character',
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
        [characters, locations, organizations, items, lores, chapters]
    );

    const filteredEntities = entities.filter((entity) =>
        entity.name.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <PlateElement {...props} as="span">
            <InlineCombobox
                value={search}
                element={element}
                setValue={setSearch}
                showTrigger={false}
                trigger="@"
            >
                <InlineComboboxInput />

                <InlineComboboxContent>
                    <InlineComboboxEmpty>No entities found</InlineComboboxEmpty>

                    <InlineComboboxGroup>
                        {filteredEntities.map((entity) => (
                            <InlineComboboxItem
                                key={entity.id}
                                value={entity.name}
                                onClick={() =>
                                    onSelectItem(
                                        editor,
                                        {
                                            key: `${entity.type}:${entity.id}`,
                                            text: entity.name,
                                        },
                                        search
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
