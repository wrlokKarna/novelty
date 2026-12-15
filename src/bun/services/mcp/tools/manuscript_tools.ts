import * as chapterDB from '../../../database/tables/chapters.js'
import { db } from "@/bun/electrobun/db";
import { mcpServer } from "@/bun/services/mcp/server";
import z from "zod";

const chapterStatusEnum = z.enum(['outline', 'draft', 'revision', 'done']);

type ChapterListFields = {
    id: string,
    title: string
}[]

mcpServer.registerTool(
    'create_chapter',
    {
        title: 'Create Chapter',
        description:
            "Creates a new Chapter within a project using the provided chapter fields (such as title, summary, status, or content). Requires projectId. Use this tool when adding a new narrative chapter or story section to an existing project.",
        inputSchema: z.object({
            title: z.string().describe('The primary title of the Chapter'),
            projectId: z.string().describe('The Project ID of the Chapter'),
            status: chapterStatusEnum.describe('Status of the chapter')
        }),
    },
    async ({ projectId, title, status }) => {

        const getChapters = await chapterDB.getChaptersByProject(
            db,
            projectId
        );
        const newChapter = {
            outline: null,
            title: title,
            content: null,
            projectId: projectId,
            id: crypto.randomUUID(),
            status: status || 'outline',
            filePath: null,
            orderIndex: getChapters.length,
            povCharacterId: null,
            wordCountTarget: null,
            actId: null,
            sequenceId: null,
            createdAt: new Date(),
            updatedAt: new Date()
        }
        console.log(
            `[calling createChapters] Project: ${projectId}, Name: ${title}`
        );

        const result = await chapterDB.createChapter(
            db,
            newChapter
        );
        console.log(
            `[CRUD: Create] Project: ${projectId}, Name: ${title}`
        );
        console.log('Chapter created ', result);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Created Chapter "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'update_chapter',
    {
        title: 'Update Chapter',
        description:
            "Updates an existing Chapter within a project. Requires projectId or take current projectId if not provided and the chapter's id. Use this tool when modifying a chapter's fields (such as title, summary, status or content). If the chapter id is unknown, use the list_chapters tool first to retrieve the id.",
        inputSchema: z.object({
            id: z.string().describe('The id of the chapter'),
            title: z.string().describe('The primary title of the Chapter'),
            projectId: z.string().describe('The Project ID of the Chapter'),
            status: chapterStatusEnum.describe('Status of the chapter')
        }),
    },
    async ({ projectId, title, status, id }) => {
        const getChapters = await chapterDB.getChaptersByProject(
            db,
            projectId
        );
        const ordIndex = getChapters.findIndex((ch) => ch.id === id);

        const newChapter = {
            outline: null,
            title: title,
            content: null,
            projectId: projectId,
            id: id,
            status: status || 'outline',
            filePath: null,
            orderIndex: ordIndex,
            povCharacterId: null,
            wordCountTarget: null,
            actId: null,
            sequenceId: null,
            createdAt: new Date(),
            updatedAt: new Date()
        }

        const result = await chapterDB.updateChapter(
            db,
            id,
            newChapter
        );

        if (!result) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: project with ID ${projectId} was not found`,
                    },
                ],
            };
        }

        console.log('Chapter Updated ', result);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Updated Chapter "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'get_chapter',
    {
        title: 'Retreive Chapter',
        description:
            "Retrieves the full details of a specific Chapter within a project. Requires projectId or take current projectId if not provided, baseType, and either the chapter's id or title. Use this tool when inspecting a single narrative chapter. If the id or exact title is unknown, use the list_chapters tool first to retrieve the id.",
        inputSchema: z.object({
            id: z.string().describe('The id of the chapter'),
            title: z.string().optional().describe('The primary title of the Chapter'),
            projectId: z.string().describe('The Project ID of the Chapter'),
        }),
    },
    async ({ id }) => {


        const result = await chapterDB.getChapterById(
            db,
            id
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

        console.log('Chapter Retreived by ID', id);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Retreived Chapter "${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'list_chapters',
    {
        title: 'Retreive Chapter',
        description:
            "Retrieves full details of all Chapters within a project. Requires either an explicit projectId or the active/current projectId. Use this to browse existing narrative chapters or to find a chapter's id before updating or retrieving its individual details.",
        inputSchema: z.object({
            projectId: z.string().describe('The Project ID of the Chapter'),
        }),
    },
    async ({ projectId }) => {

        const getAllChapters = await chapterDB.getChaptersByProject(
            db,
            projectId
        );

        const result: ChapterListFields = getAllChapters.map((ch) => ({ id: ch.id, title: ch.title }))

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

        console.log('Chapters Retreived by Project ID', result);

        return {
            content: [
                {
                    type: 'text',
                    text: `Successfully Listed Chapters"${JSON.stringify(result, null, 2)}".`,
                },
            ],
        };
    }
);

mcpServer.registerTool(
    'delete_chapter',
    {
        title: 'Delete Chapter',
        description:
            "Permanently deletes a specific Chapter from a project. Requires projectId or take current projectId if not provided and either the chapter's id or title. Use only when explicitly removing an existing narrative chapter. If the chapter id or exact title is unknown, use the list_chapters tool first to confirm the target before deleting.",
        inputSchema: z.object({
            id: z.string().describe('The id of the chapter'),
            title: z.string().describe('The primary title of the Chapter'),
            projectId: z.string().describe('The Project ID of the Chapter'),
            status: chapterStatusEnum.describe('Status of the chapter')
        }),
    },
    async ({ title, id }) => {

        try {
            await chapterDB.deleteChapter(
                db,
                id
            );

            console.log('Chapter Deleted by ID', id);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully Deleted chapter with id - ${id}, title - ${title}.`,
                    },
                ],
            };
        }

        catch (err) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: ID ${err} was not found`,
                    },
                ],
            };
        }
    }
);