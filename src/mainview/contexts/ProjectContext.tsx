import type { ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';
import { THREAD_COLORS } from '@/mainview/components/plotArchitecture/constants';
import { useRPC } from '@/mainview/contexts/RPCContext';
import type { Item, Location, Project } from '@/shared/types';
import type { NewChapter } from '@/shared/types/project';
import type {
    Character,
    CompendiumCategory,
    LoreEntry,
    Organization,
} from '@/shared/types/project/compendium';
import type {
    NewPlotThread,
    NewStoryBeat,
    PlotThread,
    StoryBeat,
} from '@/shared/types/project/manuscript';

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
    refreshStorybeats: () => void;
    refreshPlotThreads: () => void;
    removeChapter: (id: string) => void;
    removeCharacter: (id: string) => void;
    removeLocation: (id: string) => void;
    removeOrganization: (id: string) => void;
    removeItem: (id: string) => void;
    removeLore: (id: string) => void;
    removePlotThread: (id: string) => void;
    removeBeat: (id: string) => void;
    addChapter: (newChapter: Partial<NewChapter>) => void;
    addPlotThread: (newThread: Partial<NewPlotThread>) => void;
    addStoryBeat: (newBeat: Partial<NewStoryBeat>) => void;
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
        return;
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
        fetchAndSetChapters();
        return;
    }

    async function createChapter(
        chapter: Partial<NewChapter> = {}
    ): Promise<void> {
        if (!project?.id) throw new Error('No project was selected');

        const orderIndex = chapters?.length ?? 0;

        await rpc.request['db:create-chapter']({
            id: crypto.randomUUID().split('-')[0],
            projectId: project.id,
            title:
                chapter.title ??
                `Chapter ${chapters?.length ? chapters.length + 1 : 1}`,
            content: chapter.content ?? null,
            filePath: chapter.filePath ?? null,
            orderIndex: chapter.orderIndex ?? orderIndex,
            status: chapter.status ?? 'outline',
            outline: chapter.outline ?? null,
            povCharacterId: chapter.povCharacterId ?? null,
            wordCountTarget: chapter.wordCountTarget ?? null,
            actId: chapter.actId ?? null,
            sequenceId: chapter.sequenceId ?? null,
        });
    }

    function fetchAndSetCharacters() {
        if (!project) return console.error('project was not set');
        const getCharacters = rpc.request['db:get-characters'](project?.id);
        getCharacters.then((char) => {
            setCharacters(char);
        });
        return;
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
        fetchAndSetCharacters();
        return;
    }

    async function createCompendiumEntity(
        category: CompendiumCategory,
        projectId: string
    ): Promise<void> {
        if (!projectId) {
            throw new Error('No project was selected');
        }

        const label = category.charAt(0).toUpperCase() + category.slice(1);
        const id = crypto.randomUUID().split('-')[0];
        const name = `Untitled ${label}`;

        const baseData = {
            id,
            projectId,
            name,
            filePath: null,
            templateData: null,
        };

        switch (category) {
            case 'character':
                await rpc.request['db:create-character'](baseData);
                break;

            case 'location':
                await rpc.request['db:create-location'](baseData);
                break;

            case 'organization':
                await rpc.request['db:create-organization'](baseData);
                break;

            case 'item':
                await rpc.request['db:create-item'](baseData);
                break;

            case 'lore':
                await rpc.request['db:create-lore-entry'](baseData);
                break;

            default:
                throw new Error(`Unsupported compendium category: ${category}`);
        }
    }

    function fetchAndSetLocations() {
        if (!project) return console.error('project was not set');
        const locations = rpc.request['db:get-locations'](project?.id);
        locations.then((loc) => {
            setLocations(loc);
        });
        return;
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
        fetchAndSetLocations();
        return;
    }

    function fetchAndSetOrganizations() {
        if (!project) return console.error('project was not set');
        const organizations = rpc.request['db:get-organizations'](project?.id);
        organizations.then((org) => {
            setOrganizations(org);
        });
        return;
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
        fetchAndSetOrganizations();
        return;
    }

    function fetchAndSetItems() {
        if (!project) return console.error('project was not set');
        const items = rpc.request['db:get-items'](project?.id);
        items.then((it) => {
            setItems(it);
        });
        return;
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
        fetchAndSetItems();
        return;
    }

    function fetchAndSetLores() {
        if (!project) return console.error('project was not set');
        const lores = rpc.request['db:get-lore-entries'](project?.id);
        lores.then((lo) => {
            setLores(lo);
        });
        return;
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
        fetchAndSetLores();
        return;
    }

    function fetchAndSetPlotThreads() {
        if (!project) return console.error('project was not set');
        const threads = rpc.request['db:get-plot-threads'](project?.id);
        threads.then((th) => {
            setThreads(th);
        });
        return;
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
        fetchAndSetPlotThreads();
        return;
    }

    async function createPlotThread(
        thread: Partial<NewPlotThread> = {}
    ): Promise<void> {
        if (!project?.id) {
            throw new Error('No project was selected');
        }
        const newThreadColor = threads?.length
            ? THREAD_COLORS[threads.length % THREAD_COLORS.length]
            : THREAD_COLORS[0];

        await rpc.request['db:create-plot-thread']({
            id: crypto.randomUUID().split('-')[0],
            projectId: project.id,
            name: thread.name ?? 'New Plot Thread',
            description: thread.description ?? null,
            threadType: thread.threadType ?? 'subplot',
            color: newThreadColor,
            linked_beats: '[]',
        });
    }

    function fetchAndSetStoryBeats() {
        if (!project) return console.error('project was not set');
        const beats = rpc.request['db:get-story-beats'](project?.id);
        beats.then((be) => {
            setBeats(be);
        });
        return;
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
        fetchAndSetStoryBeats();
        return;
    }

    async function createStoryBeat(
        beat: Partial<NewStoryBeat> = {}
    ): Promise<void> {
        if (!project?.id) {
            throw new Error('No project was selected');
        }

        const orderIndex = beats?.length ?? 0;

        await rpc.request['db:create-story-beat']({
            id: crypto.randomUUID().split('-')[0],
            projectId: project.id,
            chapterId: beat.chapterId ?? null,
            beatType: beat.beatType ?? 'custom',
            title: beat.title ?? 'New Beat',
            description: beat.description ?? null,
            orderIndex,
            inStoryDate: beat.inStoryDate ?? null,
            dateOrder: beat.dateOrder ?? orderIndex,
            endInStoryDate: beat.endInStoryDate ?? null,
            endDateOrder: beat.endDateOrder ?? null,
            entityType: beat.entityType ?? null,
            entityId: beat.entityId ?? null,
            eventType: beat.eventType ?? 'story_beat',
            metadata: beat.metadata ?? null,
            isMultiUse: beat.isMultiUse ?? false,
        });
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
        refreshStorybeats: () => fetchAndSetStoryBeats(),
        refreshPlotThreads: () => fetchAndSetPlotThreads(),
        removeChapter: (id) => deleteChapter(id),
        removeCharacter: (id) => deleteCharacter(id),
        removeLocation: (id) => deleteLocation(id),
        removeOrganization: (id) => deleteOrganization(id),
        removeItem: (id) => deleteItem(id),
        removeLore: (id) => deleteLore(id),
        removePlotThread: (id) => deletePlotThread(id),
        removeBeat: (id) => deleteStoryBeat(id),
        addChapter: (newChapter) => createChapter(newChapter),
        addPlotThread: (newThread) => createPlotThread(newThread),
        addStoryBeat: (newBeat) => createStoryBeat(newBeat),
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
