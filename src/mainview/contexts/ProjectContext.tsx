import type { ReactNode } from 'react';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import type { Project } from '@/shared/types';
import { projectsDb } from '@/mainview/services/db';

interface ProjectContextValue {
    project: Project | null;
    isLoadingProject: boolean;
    error: unknown;
    refreshProject: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue | undefined>(
    undefined
);

export default function ProjectProvider({ children }: { children: ReactNode }) {
    const [project, setProject] = useState<Project | null>(null);
    const [isLoadingProject, setIsLoadingProject] = useState(true);
    const [error, setError] = useState<unknown>(null);

    const refreshProject = useCallback(async () => {
        setIsLoadingProject(true);
        setError(null);
        try {
            setProject((await projectsDb.getCurrent()) ?? null);
        } catch (err) {
            console.error('Failed to fetch current project:', err);
            setError(err);
            setProject(null);
        } finally {
            setIsLoadingProject(false);
        }
    }, []);

    useEffect(() => {
        void refreshProject();
    }, [refreshProject]);

    const value = useMemo<ProjectContextValue>(
        () => ({ project, isLoadingProject, error, refreshProject }),
        [project, isLoadingProject, error, refreshProject]
    );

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
