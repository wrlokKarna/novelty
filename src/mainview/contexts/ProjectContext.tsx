import type { ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';
import { THREAD_COLORS } from '@/mainview/components/plotArchitecture/constants';
import { useRPC } from '@/mainview/contexts/RPCContext';
import type { Item, Location, Project } from '@/shared/types';
import type {
    Character,
    CompendiumCategory,
    LoreEntry,
    Organization,
} from '@/shared/types/project/compendium';
import type { PlotThread, StoryBeat } from '@/shared/types/project/manuscript';

export type ChapterSummary = { id: string; title: string };

interface ProjectContextValue {
    project: Project | null;
    chapters: ChapterSummary[];
    characters: Character[];
    locations: Location[];
    organizations: Organization[];
    items: Item[];
    lores: LoreEntry[];
    threads: PlotThread[];
    beats: StoryBeat[];
    refreshProject: () => void;
    refreshChapter: () => void;
    refreshCharacter: () => void;
    refreshLocation: () => void;
    refreshOrganization: () => void;
    refreshItem: () => void;
    refreshLore: () => void;
    removeChapter: (id: string) => void;
    removeCharacter: (id: string) => void;
    removeLocation: (id: string) => void;
    removeOrganization: (id: string) => void;
    removeItem: (id: string) => void;
    removeLore: (id: string) => void;
    removePlotThread: (id: string) => void;
    removeBeat: (id: string) => void;
    addChapter: (projectId: string) => void;
    addPlotThread: (projectId: string) => void;
    addStoryBeat: (projectId: string) => void;
    addCompendiumEntity: (
        category: CompendiumCategory,
        projectId: string
    ) => void;
}

const ProjectContext = createContext<ProjectContextValue | undefined>(
    undefined
);

export default function ProjectProvider({ children }: { children: ReactNode }) {
    const rpc = useRPC();
    const [project, setProject] = useState<Project | null>(null);
    const [chapters, setChapters] = useState<ChapterSummary[] | null>(null);
    const [characters, setCharacters] = useState<Character[] | null>(null);
    const [locations, setLocations] = useState<Location[] | null>(null);
    const [organizations, setOrganizations] = useState<Organization[] | null>(
        null
    );
    const [items, setItems] = useState<Item[] | null>(null);
    const [lores, setLores] = useState<LoreEntry[] | null>(null);
    const [threads, setThreads] = useState<PlotThread[] | null>(null);
    const [beats, setBeats] = useState<StoryBeat[] | null>(null);

    async function fetchProject() {
        setProject((await rpc.request['project:get-current']()) ?? null);
    }
    if (!project) {
        fetchProject();
    }

    function fetchAndSetChapters() {
        if (!project) return console.error('project was not set');
        rpc.request['db:get-chapters'](project?.id).then((ch) => {
            const summaries: ChapterSummary[] = ch.map(({ id, title }) => ({
                id,
                title,
            }));
            setChapters(summaries);
        });
    }

    function chaptersCtx() {
        if (!chapters) {
            fetchAndSetChapters();
        }
        return chapters ?? [];
    }

    async function deleteChapter(chapterId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-chapter'](chapterId);
        return;
    }

    async function createChapter(projectId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:create-chapter']({
            id: crypto.randomUUID(),
            projectId,
            title: `Chapter ${chapters?.length ? chapters.length + 1 : 1}`,
            content: null,
            filePath: null,
            orderIndex: chapters?.length ? chapters.length : 0,
            status: 'outline',
            outline: null,
            povCharacterId: null,
            wordCountTarget: null,
            actId: null,
            sequenceId: null,
        });
        return;
    }

    function fetchAndSetCharacters() {
        if (!project) return console.error('project was not set');
        const getCharacters = rpc.request['db:get-characters'](project?.id);
        getCharacters.then((char) => {
            setCharacters(char);
        });
    }

    function charactersCtx() {
        if (!characters) {
            fetchAndSetCharacters();
        }
        return characters ?? [];
    }

    async function deleteCharacter(characterId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-character'](characterId);
        return;
    }

    async function createCompendiumEntity(
        category: CompendiumCategory,
        projectId: string
    ) {
        if (!project) return console.error('project was not set');

        const label = category.charAt(0).toUpperCase() + category.slice(1);
        const id = crypto.randomUUID();
        const name = `Untitled ${label}`;

        switch (category) {
            case 'character':
                await rpc.request['db:create-character']({
                    id,
                    projectId,
                    name,
                    filePath: null,
                    templateData: null,
                });
                break;
            case 'location':
                await rpc.request['db:create-location']({
                    id,
                    projectId,
                    name,
                    filePath: null,
                    templateData: null,
                });
                break;
            case 'organization':
                await rpc.request['db:create-organization']({
                    id,
                    projectId,
                    name,
                    filePath: null,
                    templateData: null,
                });
                break;
            case 'item':
                await rpc.request['db:create-item']({
                    id,
                    projectId,
                    name,
                    filePath: null,
                    templateData: null,
                });
                break;
            case 'lore':
                await rpc.request['db:create-lore-entry']({
                    id,
                    projectId,
                    name,
                    filePath: null,
                    templateData: null,
                });
                break;
        }
    }

    function fetchAndSetLocations() {
        if (!project) return console.error('project was not set');
        const locations = rpc.request['db:get-locations'](project?.id);
        locations.then((loc) => {
            setLocations(loc);
        });
    }

    function locationsCtx() {
        if (!locations) {
            fetchAndSetLocations();
        }
        return locations ?? [];
    }

    async function deleteLocation(locationId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-location'](locationId);
        return;
    }

    function fetchAndSetOrganizations() {
        if (!project) return console.error('project was not set');
        const organizations = rpc.request['db:get-organizations'](project?.id);
        organizations.then((org) => {
            setOrganizations(org);
        });
    }

    function organizationsCtx() {
        if (!organizations) {
            fetchAndSetOrganizations();
        }
        return organizations ?? [];
    }

    async function deleteOrganization(organizationId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-organization'](organizationId);
        return;
    }

    function fetchAndSetItems() {
        if (!project) return console.error('project was not set');
        const items = rpc.request['db:get-items'](project?.id);
        items.then((it) => {
            setItems(it);
        });
    }

    function itemsCtx() {
        if (!items) {
            fetchAndSetItems();
        }
        return items ?? [];
    }

    async function deleteItem(itemId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-item'](itemId);
        return;
    }

    function fetchAndSetLores() {
        if (!project) return console.error('project was not set');
        const lores = rpc.request['db:get-lore-entries'](project?.id);
        lores.then((lo) => {
            setLores(lo);
        });
    }

    function loresCtx() {
        if (!lores) {
            fetchAndSetLores();
        }
        return lores ?? [];
    }

    async function deleteLore(loreId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-lore-entry'](loreId);
        return;
    }

    function fetchAndSetPlotThreads() {
        if (!project) return console.error('project was not set');
        const threads = rpc.request['db:get-plot-threads'](project?.id);
        threads.then((th) => {
            setThreads(th);
        });
    }

    function plotThreadsCtx() {
        if (!threads) {
            fetchAndSetPlotThreads();
        }
        return threads ?? [];
    }

    async function deletePlotThread(threadId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-plot-thread'](threadId);
        return;
    }

    async function createPlotThread(projectId: string) {
        await rpc.request['db:create-plot-thread']({
            id: crypto.randomUUID(),
            projectId,
            name: 'New Plot Thread',
            description: null,
            threadType: 'subplot',
            color: threads?.length
                ? THREAD_COLORS[threads.length % THREAD_COLORS.length]
                : '',
            linked_beats: '[]',
        });
        return;
    }

    function fetchAndSetStoryBeats() {
        if (!project) return console.error('project was not set');
        const beats = rpc.request['db:get-story-beats'](project?.id);
        beats.then((be) => {
            setBeats(be);
        });
    }

    function storyBeatsCtx() {
        if (!beats) {
            fetchAndSetStoryBeats();
        }
        return beats ?? [];
    }

    async function deleteStoryBeat(beatId: string) {
        if (!project) return console.error('project was not set');
        await rpc.request['db:delete-story-beat'](beatId);
        return;
    }

    async function creatStoryBeat(projectId: string) {
        await rpc.request['db:create-story-beat']({
            id: crypto.randomUUID(),
            projectId,
            chapterId: null,
            beatType: 'custom',
            title: 'New Beat',
            description: null,
            orderIndex: beats?.length ? beats.length : 0,
            inStoryDate: null,
            dateOrder: beats?.length ? beats.length : 0,
            endInStoryDate: null,
            endDateOrder: null,
            entityType: null,
            entityId: null,
            eventType: 'story_beat',
            metadata: null,
            isMultiUse: false,
        });
        return;
    }

    const value: ProjectContextValue = {
        project,
        chapters: chaptersCtx(),
        characters: charactersCtx(),
        locations: locationsCtx(),
        organizations: organizationsCtx(),
        items: itemsCtx(),
        lores: loresCtx(),
        threads: plotThreadsCtx(),
        beats: storyBeatsCtx(),
        refreshProject: () => fetchProject(),
        refreshChapter: () => fetchAndSetChapters(),
        refreshCharacter: () => fetchAndSetCharacters(),
        refreshLocation: () => fetchAndSetLocations(),
        refreshOrganization: () => fetchAndSetOrganizations(),
        refreshItem: () => fetchAndSetItems(),
        refreshLore: () => fetchAndSetLores(),
        removeChapter: (id) => deleteChapter(id),
        removeCharacter: (id) => deleteCharacter(id),
        removeLocation: (id) => deleteLocation(id),
        removeOrganization: (id) => deleteOrganization(id),
        removeItem: (id) => deleteItem(id),
        removeLore: (id) => deleteLore(id),
        removePlotThread: (id) => deletePlotThread(id),
        removeBeat: (id) => deleteStoryBeat(id),
        addChapter: (projectId) => createChapter(projectId),
        addPlotThread: (projectId) => createPlotThread(projectId),
        addStoryBeat: (projectId) => creatStoryBeat(projectId),
        addCompendiumEntity: (category, projectId) =>
            createCompendiumEntity(category, projectId),
    };

    return (
        <ProjectContext.Provider value={value}>
            {children}
        </ProjectContext.Provider>
    );
}

export function useProject(): ProjectContextValue {
    const ctx = useContext(ProjectContext);

    if (!ctx) {
        throw new Error('useProject must be used inside a ProjectProvider');
    }
    return ctx;
}
