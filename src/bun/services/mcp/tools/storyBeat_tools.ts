import z from 'zod';
import { db } from '@/bun/electrobun/db';
import { mcpServer } from '@/bun/services/mcp/server';
import type {
    NewStoryBeat,
    StoryBeatType,
} from '@/shared/types/project/manuscript';
import * as storybeatDB from '../../../database/tables/storyBeats.js';

type StoryBeatListFields = {
    id: string;
    title: string;
}[];

mcpServer.registerTool(
    'create_story_beat',
    {
        title: 'Create Story Beat',
        description:
            'Creates a new Story Beat within a project using a beatType, title, and description. Requires projectId. Use this tool when adding a specific plot point, scene milestone, turning point, or pacing event to an existing project.',
        inputSchema: z.object({
            projectId: z.string().describe('The Project ID'),
            title: z.string().describe('The title of the story beat'),
            beatType: z
                .string()
                .optional()
                .describe(
                    'The beat types can be (opening-image, theme-stated, setup, catalyst, debate, break-into-two, b-story, fun-and-games, midpoint, bad-guys-close-in, all-is-lost, dark-night-of-soul, break-into-three, climax, falling-action, finale, final-image, custom) and consider even if the text of the beat types does not include "-" between texts and can be lowercase or uppercase of the story beat'
                ),
            description: z
                .string()
                .optional()
                .describe('The description of the story beat'),
            isMultiUse: z
                .boolean()
                .optional()
                .describe('Whether the story beat can be used multiple times'),
        }),
    },
    async ({ title, projectId, beatType, description, isMultiUse }) => {
        console.log(`[calling create_story_beat] Name: ${title}`);

        const newStoryBeat = {
            id: crypto.randomUUID(),
            projectId: projectId,
            chapterId: null,
            orderIndex: 1,
            title: title,
            beatType: (beatType ?? 'custom') as StoryBeatType,
            fieldType: null,
            description: description ?? null,
            inStoryDate: null,
            dateOrder: 1,
            endInStoryDate: null,
            endDateOrder: null,
            entityType: null,
            entityId: null,
            eventType: 'story_beat',
            metadata: null,
            isMultiUse: isMultiUse ?? false,
        };

        const result = await storybeatDB.createBeat(db, newStoryBeat);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Created Story Beat "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'list_story_beats',
    {
        title: 'Retrieve all story beats',
        description:
            "Retrieves full details of all available Story Beats within a project. Requires either an explicit projectId or the active/current projectId. Use this to browse existing plot points, scene milestones, or narrative events, or to find a story beat's id before updating or retrieving its individual details.",
        inputSchema: z.object({
            projectId: z.string().describe('The ID of the project'),
        }),
    },
    async ({ projectId }) => {
        console.log(`[Calling list_story_beats] for Project: ${projectId}`);
        const getAllStoryBeats = await storybeatDB.getBeatsByProject(
            db,
            projectId
        );

        const result: StoryBeatListFields = getAllStoryBeats.map((st) => ({
            id: st.id,
            title: st.title,
        }));

        if (!result || result.length === 0) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: project with ID ${projectId} was not found`,
                    },
                ],
            };
        }

        console.log('[Story Beats:', result);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Listed Story Beats "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'get_story_beat',
    {
        title: 'Retrieve story_beat',
        description:
            "Retrieves the full details of a specific Story Beat within a project. Requires projectId or take current projectId if not provided and either the story beat's id or title. Use this tool when inspecting a single plot point, scene milestone, or narrative event. If the story beat id or exact title is unknown, use the list_story_beats tool first to retreive the id.",
        inputSchema: z.object({
            id: z.string().describe('The ID of the story beat'),
            title: z.string().describe('The title of the story beat'),
            projectId: z.string().optional().describe('The ID of the project'),
        }),
    },
    async ({ id }) => {
        console.log(`[Calling get_story_beat] for Id: ${id}`);
        const result = await storybeatDB.getBeatById(db, id);
        console.log('[Get Story Beat:', result);

        if (!result) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: story beat with ID ${id} was not found`,
                    },
                ],
            };
        }

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Retreived Story Beat "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'update_story_beat',
    {
        title: 'Update Story beat',
        description:
            "Updates an existing Story Beat within a project. Requires projectId or take current projectId if not provided and either the story beat's id or title. Use this tool when modifying a plot point, scene milestone, or narrative event (such as its beat type, title, or description). If the story beat id or exact title is unknown, use the list_story_beats tool first to retreive the id.",
        inputSchema: z.object({
            id: z
                .string()
                .describe('The unique ID of the story beat to update'),
            title: z.string().optional().describe('New title if updating'),
            description: z
                .string()
                .optional()
                .describe('The description of the story beat'),
            projectId: z
                .string()
                .optional()
                .describe('The projectId of the story beat'),
            beatType: z
                .string()
                .optional()
                .describe('Beat type of the story beat'),
            fieldType: z
                .enum([
                    'characterField',
                    'locationField',
                    'organizationField',
                    'itemField',
                    'loreField',
                ])
                .nullable()
                .optional()
                .describe('Compendium field type the beat is scoped to'),
            isMultiUse: z
                .boolean()
                .optional()
                .describe('Whether the story beat can be used multiple times'),
        }),
    },

    async ({
        id,
        projectId,
        description,
        title,
        beatType,
        fieldType,
        isMultiUse,
    }) => {
        const newStoryBeat: Record<string, unknown> = {};
        if (projectId !== undefined) newStoryBeat.projectId = projectId;
        if (title !== undefined) newStoryBeat.title = title;
        if (description !== undefined) newStoryBeat.description = description;
        if (beatType !== undefined)
            newStoryBeat.beatType = (beatType ?? 'custom') as StoryBeatType;
        if (fieldType !== undefined) newStoryBeat.fieldType = fieldType;
        if (isMultiUse !== undefined) newStoryBeat.isMultiUse = isMultiUse;

        console.log(`[story beat update with] ${id} and ${title}`);
        const result = await storybeatDB.updateBeat(
            db,
            id,
            newStoryBeat as NewStoryBeat
        );

        if (!result) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: ID ${id} was not found`,
                    },
                ],
            };
        }
        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Updated Story Beat "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'delete_story_beat',
    {
        title: 'Delete Story beat',
        description:
            "Permanently deletes a specific Story Beat from a project. Requires projectId and either the story beat's id or title. Use only when explicitly removing an existing plot point, scene milestone, or narrative event. If the story beat id or exact title is unknown, use the list_story_beats tool first to confirm the target before deleting.",
        inputSchema: z.object({
            id: z
                .string()
                .describe('The unique ID of the story beat to delete'),
            title: z.string().optional().describe('title of the story beat'),
            projectId: z
                .string()
                .optional()
                .describe('The projectId of the story beat'),
        }),
    },

    async ({ id, title }) => {
        try {
            await storybeatDB.deleteBeat(db, id);

            console.log(`storybeat id delete with: ${id}`);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully Deleted Story Beat id - ${id}, title - ${title}.`,
                    },
                ],
            };
        } catch (err) {
            console.log('[tools.ts]', err);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: ID ${id}, ${title} was not found`,
                    },
                ],
            };
        }
    }
);
