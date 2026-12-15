import type { NewProject, Project } from '@/shared/types';
import type { NewSeries, Series } from '@/shared/types/series';
import { db } from './client';

export const projectsDb = {
    getCurrent(): Promise<Project | null | undefined> {
        return db()['project:get-current']();
    },
    setCurrent(id: string): Promise<Project | null | undefined> {
        return db()['project:set-current'](id);
    },
    list(): Promise<Project[]> {
        return db()['db:get-projects']();
    },
    get(id: string): Promise<Project | undefined> {
        return db()['db:get-project'](id);
    },
    create(data: NewProject): Promise<Project> {
        return db()['db:create-project'](data);
    },
    update(
        id: string,
        data: Partial<NewProject>
    ): Promise<Project | undefined> {
        return db()['db:update-project']({ id, data });
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-project'](id);
    },
    saveSystemPrompt(projectId: string, prompt: string): Promise<void> {
        return db()['db:save-project-system-prompt']({ projectId, prompt });
    },
    getSystemPrompt(projectId: string): Promise<string | null> {
        return db()['db:get-project-system-prompt'](projectId);
    },
};

export const seriesDb = {
    list(): Promise<Series[]> {
        return db()['db:list-series']();
    },
    get(id: string): Promise<Series | undefined> {
        return db()['db:get-series'](id);
    },
    create(data: NewSeries): Promise<Series> {
        return db()['db:create-series'](data);
    },
    update(id: string, data: Partial<NewSeries>): Promise<Series | undefined> {
        return db()['db:update-series']({ id, data });
    },
    remove(id: string): Promise<void> {
        return db()['db:delete-series'](id);
    },
    getProjects(seriesId: string) {
        return db()['db:get-series-projects'](seriesId);
    },
};
