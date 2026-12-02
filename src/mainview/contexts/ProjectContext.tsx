import type { ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';
import { useRPC } from '@/mainview/contexts/RPCContext';
import type { Item, Location, Project } from '@/shared/types';
import type {
    Character,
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

    function fetchAndSetCharacters() {
        if (!project) return console.error('project was not set');
        const characters = rpc.request['db:get-characters'](project?.id);
        characters.then((char) => {
            setCharacters(char);
        });
    }

    function charactersCtx() {
        if (!characters) {
            fetchAndSetCharacters();
        }
        return characters ?? [];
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

    function fetchAndSetThreads() {
        if (!project) return console.error('project was not set');
        const threads = rpc.request['db:get-plot-threads'](project?.id);
        threads.then((th) => {
            setThreads(th);
        });
    }

    function threadsCtx() {
        if (!threads) {
            fetchAndSetThreads();
        }
        return threads ?? [];
    }

    function fetchAndSetBeats() {
        if (!project) return console.error('project was not set');
        const beats = rpc.request['db:get-story-beats'](project?.id);
        beats.then((be) => {
            setBeats(be);
        });
    }

    function beatsCtx() {
        if (!beats) {
            fetchAndSetBeats();
        }
        return beats ?? [];
    }

    const value: ProjectContextValue = {
        project,
        chapters: chaptersCtx(),
        characters: charactersCtx(),
        locations: locationsCtx(),
        organizations: organizationsCtx(),
        items: itemsCtx(),
        lores: loresCtx(),
        threads: threadsCtx(),
        beats: beatsCtx(),
        refreshProject: () => fetchProject(),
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
