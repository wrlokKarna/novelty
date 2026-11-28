import type { ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';
import { useRPC } from '@/mainview/contexts/RPCContext';
import type { Location, Project } from '@/shared/types';
import type { Chapter } from '@/shared/types/project';
import type {
    Character,
    Organization,
} from '@/shared/types/project/compendium';

interface ProjectContextValue {
    project: Project | null;
    chapters: Chapter[];
    characters: Character[];
    locations: Location[];
    organizations: Organization[];
}

const ProjectContext = createContext<ProjectContextValue | undefined>(
    undefined
);

export default function ProjectProvider({ children }: { children: ReactNode }) {
    const rpc = useRPC();
    const [project, setProject] = useState<Project | null>(null);
    const [chapters, setChapters] = useState<Chapter[] | null>(null);
    const [characters, setCharacters] = useState<Character[] | null>(null);
    const [locations, setLocations] = useState<Location[] | null>(null);
    const [organizations, setOrganizations] = useState<Organization[] | null>(
        null
    );

    async function fetchProject() {
        setProject((await rpc.request['project:get-current']()) ?? null);
    }
    if (!project) {
        fetchProject();
    }

    function fetchAndSetChapters() {
        if (!project) return console.error('project was not set');
        const chapters = rpc.request['db:get-chapters'](project?.id);
        chapters.then((ch) => {
            setChapters(ch);
        });
    }

    function ChaptersCtx() {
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

    function CharactersCtx() {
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

    function LocationsCtx() {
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

    function OrganizationsCtx() {
        if (!organizations) {
            fetchAndSetOrganizations();
        }
        return organizations ?? [];
    }

    const value: ProjectContextValue = {
        project,
        chapters: ChaptersCtx(),
        characters: CharactersCtx(),
        locations: LocationsCtx(),
        organizations: OrganizationsCtx(),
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
