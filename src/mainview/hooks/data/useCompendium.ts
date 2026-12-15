import { useCallback, useEffect, useState } from 'react';
import { compendiumDb } from '@/mainview/services/db';
import type { Item, Location } from '@/shared/types';
import type {
    Character,
    LoreEntry,
    Organization,
} from '@/shared/types/project/compendium';

export function useCompendium(projectId: string | null | undefined) {
    const [characters, setCharacters] = useState<Character[]>([]);
    const [locations, setLocations] = useState<Location[]>([]);
    const [organizations, setOrganizations] = useState<Organization[]>([]);
    const [items, setItems] = useState<Item[]>([]);
    const [loreEntries, setLoreEntries] = useState<LoreEntry[]>([]);

    const refresh = useCallback(async () => {
        if (!projectId) {
            setCharacters([]);
            setLocations([]);
            setOrganizations([]);
            setItems([]);
            setLoreEntries([]);
            return;
        }
        const [chars, locs, orgs, its, lore] = await Promise.all([
            compendiumDb.characters.list(projectId),
            compendiumDb.locations.list(projectId),
            compendiumDb.organizations.list(projectId),
            compendiumDb.items.list(projectId),
            compendiumDb.lore.list(projectId),
        ]);
        setCharacters(chars ?? []);
        setLocations(locs ?? []);
        setOrganizations(orgs ?? []);
        setItems(its ?? []);
        setLoreEntries(lore ?? []);
    }, [projectId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    return {
        characters,
        locations,
        organizations,
        items,
        loreEntries,
        setCharacters,
        setLocations,
        setOrganizations,
        setItems,
        setLoreEntries,
        refresh,
        db: compendiumDb,
    };
}
