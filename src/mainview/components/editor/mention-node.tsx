import * as React from 'react';
import { getMentionOnSelectItem } from '@platejs/mention';
import type { TComboboxInputElement, TMentionElement } from 'platejs';
import type { PlateElementProps } from 'platejs/react';
import { PlateElement, useFocused, useSelected } from 'platejs/react';
import { useProject } from '@/mainview/contexts/ProjectContext';
import { useChapters } from '@/mainview/hooks/data/useChapters';
import { useCompendium } from '@/mainview/hooks/data/useCompendium';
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

type CompendiumMentionElement = TMentionElement & {
    key?: string;
};

const onSelectItem = getMentionOnSelectItem();

export function MentionElement(
    props: PlateElementProps<CompendiumMentionElement>
) {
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
                'data-mention-key': element.key,
                'data-mention-value': element.value,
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

    const [search, setSearch] = React.useState('');

    const { project } = useProject();

    const { chapters } = useChapters(project?.id);
    const { characters, locations, organizations, items, loreEntries } =
        useCompendium(project?.id);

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
            ...loreEntries.map((lore) => ({
                id: lore.id,
                name: lore.name,
                type: 'Lore' as const,
            })),
        ],
        [chapters, characters, locations, organizations, items, loreEntries]
    );

    return (
        <PlateElement {...props} as="span">
            <InlineCombobox
                element={element}
                trigger="@"
                value={search}
                setValue={setSearch}
            >
                <InlineComboboxInput />

                <InlineComboboxContent>
                    <InlineComboboxEmpty>No entities found</InlineComboboxEmpty>

                    <InlineComboboxGroup>
                        {entities.map((entity) => {
                            const entityKey = `${entity.type}:${entity.id}`;

                            return (
                                <InlineComboboxItem
                                    key={entityKey}
                                    value={entity.name}
                                    label={entity.name}
                                    keywords={[entity.type]}
                                    onClick={() =>
                                        onSelectItem(
                                            editor,
                                            {
                                                key: entityKey,
                                                text: entity.name,
                                            },
                                            search
                                        )
                                    }
                                    className="plate-combobox-item-mention"
                                >
                                    <span className="plate-combobox-item-name">
                                        {entity.name}
                                    </span>
                                    <span className="plate-combobox-item-type">
                                        {entity.type}
                                    </span>
                                </InlineComboboxItem>
                            );
                        })}
                    </InlineComboboxGroup>
                </InlineComboboxContent>
            </InlineCombobox>

            {props.children}
        </PlateElement>
    );
}
