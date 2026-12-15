import { z } from 'zod';
import type { Item, Location } from '@/shared/types/index.js';
import type {
    PlotThreadType,
    StoryBeatType,
} from '@/shared/types/project/manuscript/index.js';
import type {
    Character,
    CompendiumCategory,
    LoreEntry,
    Organization,
} from '../../../shared/types/project/compendium/index.js';
import * as characterDB from '../../database/tables/characters.js';
import * as itemDB from '../../database/tables/items.js';
import * as locationDB from '../../database/tables/locations.js';
import * as loreDB from '../../database/tables/lore.js';
import * as organizationDB from '../../database/tables/organizations.js';
import * as plotthreadDB from '../../database/tables/plotThreads.js';
import * as projectDB from '../../database/tables/projects.js';
import * as storybeatDB from '../../database/tables/storyBeats.js';
import * as templatesDB from '../../database/tables/templates.js';
import type { NewEntityTemplate } from '../../database/tables/templates.js';
import { db } from '../../electrobun/db';
//import { characters } from '../../schema/index.js';
//import { eq } from 'drizzle-orm';
//import { db } from '../../database/index.js';
import { mcpServer } from './server.js';

const compendiumCategoryEnum = z.enum([
    'character',
    'location',
    'organization',
    'item',
    'lore',
]);

// export type CompendiumCategory = z.infer<typeof compendiumCategoryEnum>;
export default function registerAllTools() {
    mcpServer.registerTool(
        'get_project_details',
        {
            title: 'Get Project Details',
            description:
                'Retrieve comprehensive details, configuration, and metadata for a specific project.',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
            }),
        },
        async ({ projectId }) => {
            console.log(
                `[CRUD: Read] Fetching details for Project: ${projectId}`
            );
            const project = await projectDB.getProjectById(db, projectId);
            console.log('[CRUD: Project]', project);

            // Example DB query logic:
            /*
            const [project] = await db.select().from(projects).where(
                eq(projects.id, projectId)
            );
            */

            /* Mock return for demonstration
            return {
                content: [
                    {
                        type: 'text',
                        text: `Retrieved details for project ${projectId}.`,
                    },
                ],
            };
            */
            if (!project) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: Project with ID ${projectId} was not found.`,
                        },
                    ],
                };
            }
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(project, null, 2),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_template',
        {
            title: 'Retrieve a Template',
            description:
                'Retrive Compendium entity(character, location, organization, item, lore) details using project id or current project id and base type.',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the entity'
                ),
            }),
        },
        async ({ projectId, baseType }) => {
            console.log(
                `[Calling get_template] for Project: ${projectId}, Type: ${baseType}`
            );
            const template = await getTemplateByType(projectId, baseType);
            console.log(`[CRUD: Read] Template:`, template);

            /*
            return {
                content: [
                    {
                        type: 'text',
                        text: `Retrieved template for compendium category ${baseType} for project ${projectId}.`,
                    },
                ],
            };
            */
            if (!template) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: Template for compendium category ${baseType} for project ${projectId} was not found.`,
                        },
                    ],
                };
            }
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(template, null, 2),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'create_entity',
        {
            title: 'Create Entity',
            description:
                'Create a new dynamic entity (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the entity'
                ),
                // A flexible record where the LLM can populate whatever custom fields
                // are defined in your entity_templates table for this baseType
                attributes: z
                    .record(z.string(), z.any())
                    .describe(
                        'Key-value pairs matching the template fields (e.g. { age: 25, role: "Hero" })'
                    ),
            }),
        },
        async ({ projectId, baseType, attributes }) => {
            const newEntityTemplate = {
                id: crypto.randomUUID(),
                projectId: projectId,
                baseType: baseType,
                customFields: [],
                layout: null,
            };
            console.log(
                `[calling create_entity] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );

            const template = await createEntity(newEntityTemplate, baseType);
            console.log(
                `[CRUD: Create] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );
            console.log('Entity created ', template);
            // Optional: Fetch the entity template from database to validate or inspect custom_fields
            /*
            const template = await db.query.entityTemplates.findFirst({
                where: (t, { and, eq }) => and(eq(t.projectId, projectId), eq(t.baseType, baseType))
            });

            // template?.custom_fields contains your FieldDefinition[] array[cite: 1, 2]!

            // TODO: Insert into your database entity table, saving `attributes` into your JSON data column
            // Example DB insertion logic:
            const newEntity = await db.insert(entities).values({
                projectId,
                baseType,
                name,
                attributes: JSON.stringify(attributes),
                createdAt: Date.now(),
                updatedAt: Date.now(),
            }).returning();
*/
            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully created ${baseType} "${name}" with ${Object.keys(attributes).length} custom attributes.`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_entity',
        {
            title: 'Get Entity',
            description:
                'Retrieve details for a specific entity by its ID and baseType within a project.',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
                baseType: compendiumCategoryEnum
                    .optional()
                    .describe('Optional category filter'),
                entityId: z
                    .string()
                    .describe('The ID of the entity to retrieve'),
            }),
        },
        async ({ projectId, baseType, entityId }) => {
            console.log(
                `[CRUD: Read] Fetching entity: ${entityId} for Project: ${projectId}, type: ${baseType}`
            );

            const entity = await getEntityByType(entityId, baseType);
            //console.log(`[CRUD: Read] Entity: ${JSON.stringify(entity)}`);
            console.log(`[CRUD: Read] Entity:`, entity);

            // Example DB query logic:
            /*
        const [entity] = await db.select().from(entities).where(
            and(eq(entities.projectId, projectId), eq(entities.id, entityId))
        );
        */

            if (!entity) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: Entity with ID ${entityId} was not found.`,
                        },
                    ],
                };
            }

            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(entity),
                    },
                ],
            };

            /* Mock return for demonstration
            return {
                content: [
                    {
                        type: 'text',
                        text: `Retrieved details for entity ${entityId} in project ${projectId}.`,
                    },
                ],
            };
            */
        }
    );

    mcpServer.registerTool(
        'list_entities',
        {
            title: 'List Entities',
            description:
                'List or search entities in a project, optionally filtered by category type.',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
                baseType: compendiumCategoryEnum
                    .optional()
                    .describe('Optional category filter'),
            }),
        },
        async ({ projectId, baseType }) => {
            console.log(
                `[CRUD: Read] Fetching entities for Project: ${projectId}, Type: ${baseType || 'all'}`
            );
            const entities = await getAllEntities(projectId, baseType);
            console.log(`[CRUD: Read] Entities:`, entities);

            // Example DB query logic:
            /*
            const results = await db.select().from(entities).where(
                baseType
                    ? and(eq(entities.projectId, projectId), eq(entities.baseType, baseType))
                    : eq(entities.projectId, projectId)
            );


            Mock return for demonstration
            return {
                content: [
                    {
                        type: 'text',
                        text: `Fetched entities for project ${projectId}.`,
                    },
                ],
            };
            */

            if (!entities) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: No ${baseType} entities found in project ${projectId}`,
                        },
                    ],
                };
            }

            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(entities),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'update_entity',
        {
            title: 'Update Entity',
            description:
                "Update an existing entity's name or custom field attributes.",
            inputSchema: z.object({
                entityId: z
                    .string()
                    .describe('The unique ID of the entity to update'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the entity'
                ),
                projectId: z.string().describe('The ID of the project'),
                attributes: z
                    .record(z.string(), z.any())
                    .optional()
                    .describe(
                        'Updated or partial custom field key-value pairs'
                    ),
            }),
        },
        async ({ entityId, baseType, projectId }) => {
            const newEntityTemplate = {
                id: entityId,
                projectId: projectId,
                baseType: baseType,
                customFields: [],
                layout: null,
            };

            const template = await updateEntity(
                entityId,
                newEntityTemplate,
                baseType
            );
            console.log(`[CRUD: Update] Entity ID: ${template}`);

            // Example DB update logic:
            /*
            await db.update(entities)
                .set({
                    ...(name && { name }),
                    ...(attributes && { attributes: JSON.stringify(attributes) }),
                    updatedAt: Date.now()
                })
                .where(eq(entities.id, entityId));
            */

            if (!template) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: Entity with ID ${entityId} was not found.`,
                        },
                    ],
                };
            }

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully updated entity ${entityId}.`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'delete_entity',
        {
            title: 'Delete Entity',
            description:
                'Delete an entity from the compendium database by its ID.',
            inputSchema: z.object({
                entityId: z
                    .string()
                    .describe('The unique ID of the entity to delete'),
            }),
        },

        async ({ entityId }) => {
            try {
                await templatesDB.deleteTemplate(db, entityId);
                console.log(`[CRUD: Delete] Entity ID: ${entityId}`);

                // Example DB delete logic:
                /*
                await db.delete(entities).where(eq(entities.id, entityId));
                */
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Successfully deleted entity ${entityId}.`,
                        },
                    ],
                };
            } catch (err) {
                console.log('error', err);

                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: Entity with ID ${entityId} was not found.`,
                        },
                    ],
                };
            }
        }
    );

    mcpServer.registerTool(
        'create_story_beat',
        {
            title: 'Create Story Beat',
            description:
                'Create new story beat based on project ID,beat type, title and description',
            inputSchema: z.object({
                projectId: z.string().describe('The Project ID'),
                title: z.string().describe('The title of the story beat'),
                beatType: z
                    .string()
                    .optional()
                    .describe('The beat type of the story beat'),
                description: z
                    .string()
                    .optional()
                    .describe('The description of the story beat'),
                isMultiUse: z
                    .boolean()
                    .optional()
                    .describe(
                        'Whether the story beat can be used multiple times'
                    ),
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
                        text: `Successfully created with ${result} storybeat`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_story_beat_by_proj_id',
        {
            title: 'Retrieve story_beat',
            description:
                'Retrieves story_beat for a specific manuscript chapter and compendium category within a project',
            inputSchema: z.object({
                projectId: z.string().describe('The ID of the project'),
            }),
        },
        async ({ projectId }) => {
            console.log(`[Calling get_story_beat] for Project: ${projectId}`);
            const storyBeat = await storybeatDB.getBeatsByProject(
                db,
                projectId
            );
            console.log('[Get Story Beat:', storyBeat);

            if (!storyBeat) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: project with ID ${projectId} was not found`,
                        },
                    ],
                };
            }

            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(storyBeat),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_story_beat_by_id',
        {
            title: 'Retrieve story_beat',
            description:
                'Retrieves story_beat for a specific manuscript chapter and compendium category within a project',
            inputSchema: z.object({
                id: z.string().describe('The ID of the story beat'),
                projectId: z
                    .string()
                    .optional()
                    .describe('The ID of the project'),
            }),
        },
        async ({ id }) => {
            console.log(`[Calling get_story_beat] for Id: ${id}`);
            const storyBeat = await storybeatDB.getBeatById(db, id);
            console.log('[Get Story Beat:', storyBeat);

            if (!storyBeat) {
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
                        text: JSON.stringify(storyBeat),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'update_story_beat',
        {
            title: 'Update Story beat',
            description: "Update an existing story beat's title",
            inputSchema: z.object({
                id: z
                    .string()
                    .describe('The unique ID of the story beat to update'),
                name: z.string().optional().describe('New title if updating'),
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
                    .describe(
                        'Whether the story beat can be used multiple times'
                    ),
            }),
        },

        async ({
            id,
            projectId,
            description,
            name,
            beatType,
            fieldType,
            isMultiUse,
        }) => {
            const newStoryBeat: Record<string, unknown> = {};
            if (projectId !== undefined) newStoryBeat.projectId = projectId;
            if (name !== undefined) newStoryBeat.title = name;
            if (description !== undefined)
                newStoryBeat.description = description;
            if (beatType !== undefined)
                newStoryBeat.beatType = (beatType ?? 'custom') as StoryBeatType;
            if (fieldType !== undefined) newStoryBeat.fieldType = fieldType;
            if (isMultiUse !== undefined) newStoryBeat.isMultiUse = isMultiUse;

            console.log(`[story beat update with] ${id} and ${name}`);
            const UpdateBeat = await storybeatDB.updateBeat(
                db,
                id,
                newStoryBeat as any
            );

            if (!UpdateBeat) {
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
                        text: `Successfully updated story beat ${id}`,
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
                'Delete story beat from the story_beats table in novelty db',
            inputSchema: z.object({
                id: z
                    .string()
                    .describe('The unique ID of the story beat to delete'),
            }),
        },

        async ({ id }) => {
            try {
                await storybeatDB.deleteBeat(db, id);

                console.log(`storybeat id delete with: ${id}`);

                return {
                    content: [
                        {
                            type: 'text',
                            text: `Successfully deleted story beat ${id}`,
                        },
                    ],
                };
            } catch (err) {
                console.log('[tools.ts]', err);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: ID ${id} was not found`,
                        },
                    ],
                };
            }
        }
    );

    mcpServer.registerTool(
        'create_plot_thread',
        {
            title: 'Create Plot Thread',
            description:
                'Create new plot thread based on project ID,thread type, title and description',
            inputSchema: z.object({
                title: z.string().describe('The title of the plot thread'),
                threadType: z
                    .string()
                    .optional()
                    .describe('The thread type of the plot thread'),
                description: z
                    .string()
                    .optional()
                    .describe('The description of the plot thread'),
                projectId: z.string().optional().describe('The Project ID'),
                color: z
                    .string()
                    .optional()
                    .describe('Color of the plot thread'),
            }),
        },
        async ({ title, threadType, description, projectId, color }) => {
            console.log(`[calling create_plot_thread] Name: ${title}`);

            const newPlotThread = {
                id: crypto.randomUUID(),
                projectId: projectId ?? 'null',
                color: color ?? 'blue',
                name: title,
                threadType: (threadType ?? 'subplot') as PlotThreadType,
                description: description ?? null,
            };

            const result = await plotthreadDB.createThread(db, newPlotThread);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully created with ${result} plot thread`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_plot_thread_by_id',
        {
            title: 'Retreive Plot Thread',
            description: 'Retreive plot thread based on ID',
            inputSchema: z.object({
                id: z.string().describe('The id of the plot thread'),
            }),
        },
        async ({ id }) => {
            const result = await plotthreadDB.getThreadById(db, id);

            if (!result) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `ERROR: ID ${id} was not found`,
                        },
                    ],
                };
            }

            console.log(`[calling get_story_beat] ID: ${id}`);
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(result),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_plot_thread_by_proj_id',
        {
            title: 'Retreive Plot Thread',
            description: 'Retreive plot thread based on Project ID',
            inputSchema: z.object({
                projectId: z.string().describe('The id of the project'),
            }),
        },
        async ({ projectId }) => {
            const result = await plotthreadDB.getThreadsByProject(
                db,
                projectId
            );

            if (!result) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `ERROR: Project ID ${projectId} was not found`,
                        },
                    ],
                };
            }

            console.log(`[calling get_story_beat] ID: ${projectId}`);
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(result),
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'update_plot_thread',
        {
            title: 'Update Plot Thread',
            description: 'Update existing plot thread based on ID',
            inputSchema: z.object({
                title: z
                    .string()
                    .optional()
                    .describe('The title of the plot thread'),
                description: z
                    .string()
                    .optional()
                    .describe('The description of the plot thread'),
                id: z.string().describe('The id of the plot thread'),
                projectId: z
                    .string()
                    .optional()
                    .describe('Project Id of the plot thread'),
                color: z
                    .string()
                    .optional()
                    .describe('Color of the plot thread'),
                threadType: z
                    .string()
                    .optional()
                    .describe('Thread type of the plot thread'),
            }),
        },
        async ({ title, description, id, projectId, color, threadType }) => {
            const newPlotThread = {
                id: crypto.randomUUID(),
                projectId: projectId,
                color: color ?? 'blue',
                name: title,
                threadType: (threadType ?? 'subplot') as PlotThreadType,
                description: description ?? null,
            };

            const result = await plotthreadDB.updateThread(
                db,
                id,
                newPlotThread
            );

            if (!result) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `ERROR: ID ${id} was not found`,
                        },
                    ],
                };
            }
            console.log(`[calling update_plot_thread] id: ${id}`);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully updated ${result} plot thread`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'delete_plot_thread',
        {
            title: 'Delete Plot Thread',
            description: 'Delete plot thread based on ID',
            inputSchema: z.object({
                id: z.string().describe('The id of the plot thread'),
            }),
        },
        async ({ id }) => {
            await plotthreadDB.deleteThread(db, id);

            try {
                await plotthreadDB.deleteThread(db, id);

                console.log(`plotThread id delete with: ${id}`);

                return {
                    content: [
                        {
                            type: 'text',
                            text: `Successfully deleted plot thread ${id}`,
                        },
                    ],
                };
            } catch (err) {
                console.log('[tools.ts]', err);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: ID ${id} was not found`,
                        },
                    ],
                };
            }
        }
    );

    mcpServer.registerTool(
        'create_compendium',
        {
            title: 'Create Compendium',
            description:
                'Create a new dynamic Compendium (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                name: z.string().describe('The primary name of the Compendium'),
                projectId: z.string().describe('The ID of the project'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the Compendium'
                ),
            }),
        },
        async ({ projectId, name, baseType }) => {
            const newEntityTemplate = {
                id: crypto.randomUUID(),
                projectId: projectId,
                name: name,
                filePath: null,
                templateData: null,
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            console.log(
                `[calling createCompendium] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );

            const template = await createCompendium(
                newEntityTemplate,
                baseType
            );
            console.log(
                `[CRUD: Create] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );
            console.log('Compendium created ', template);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully created ${baseType} "${name}".`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'update_compendium',
        {
            title: 'Update Compendium',
            description:
                'Update a existing Compendium (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                name: z.string().describe('The primary name of the Compendium'),
                projectId: z.string().describe('The ID of the project'),
                id: z
                    .string()
                    .describe('The unique ID of the Compendium to update'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the Compendium'
                ),
            }),
        },
        async ({ id, projectId, name, baseType }) => {
            const newEntityTemplate = {
                id: id,
                projectId: projectId,
                name: name,
                filePath: null,
                templateData: null,
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            console.log(
                `[calling updateCompendium] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );

            const template = await updateCompendium(
                id,
                newEntityTemplate,
                baseType
            );
            console.log('Compendium updated ', template);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully updated ${baseType} "${name}".`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_compendium_by_id',
        {
            title: 'Retrive Compendium',
            description:
                'Retrive a existing Compendium (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                name: z
                    .string()
                    .optional()
                    .describe('The primary name of the Compendium'),
                projectId: z.string().describe('The ID of the project'),
                id: z
                    .string()
                    .describe('The unique ID of the Compendium to update'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the Compendium'
                ),
            }),
        },
        async ({ id, projectId, name, baseType }) => {
            console.log(
                `[calling getChar] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );

            const template = await getCompendiumById(id, baseType);
            console.log('Compendium Retreived ', template);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully Retreived ${baseType} "${name}".`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'get_compendium_by_proj_id',
        {
            title: 'Retrive Compendium',
            description:
                'Retrive a existing Compendium (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                name: z
                    .string()
                    .optional()
                    .describe('The primary name of the Compendium'),
                projectId: z.string().describe('The ID of the project'),
                id: z
                    .string()
                    .describe('The unique ID of the Compendium to update'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the Compendium'
                ),
            }),
        },
        async ({ projectId, name, baseType }) => {
            console.log(
                `[calling getCompendium] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
            );

            const template = await getCompendiumByProjectId(
                projectId,
                baseType
            );
            console.log('Compendium Retreived ', template);

            return {
                content: [
                    {
                        type: 'text',
                        text: `Successfully Retreived ${baseType} "${name}".`,
                    },
                ],
            };
        }
    );

    mcpServer.registerTool(
        'delete_compendium',
        {
            title: 'Delete Compendium',
            description:
                'Delete a existing Compendium (character, location, organization, item, lore) inside a project using its custom template fields.',
            inputSchema: z.object({
                name: z
                    .string()
                    .optional()
                    .describe('The primary name of the Compendium'),
                projectId: z.string().describe('The ID of the project'),
                id: z
                    .string()
                    .describe('The unique ID of the Compendium to update'),
                baseType: compendiumCategoryEnum.describe(
                    'The category/base type of the Compendium'
                ),
            }),
        },
        async ({ id, projectId, name, baseType }) => {
            try {
                console.log(
                    `[calling deleteChar] Project: ${projectId}, Type: ${baseType}, Name: ${name}`
                );

                await deleteCompendium(id, baseType);

                return {
                    content: [
                        {
                            type: 'text',
                            text: `Successfully Deleted ${baseType} "${name}".`,
                        },
                    ],
                };
            } catch (err) {
                console.log('[tools.ts]', err);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Error: ID ${id} was not found`,
                        },
                    ],
                };
            }
        }
    );

    console.log('🛠️ All MCP tools registered successfully.');
}

async function getEntityByType(
    entityId: string,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.getCharacterById(db, entityId);
        case 'location':
            return await locationDB.getLocationById(db, entityId);
        case 'organization':
            return await organizationDB.getOrganizationById(db, entityId);
        case 'item':
            return await itemDB.getItemById(db, entityId);
        case 'lore':
            return await loreDB.getLoreEntryById(db, entityId);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function getAllEntities(
    projectId: string,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.getCharactersByProject(db, projectId);
        case 'location':
            return await locationDB.getLocationsByProject(db, projectId);
        case 'organization':
            return await organizationDB.getOrganizationsByProject(
                db,
                projectId
            );
        case 'item':
            return await itemDB.getItemsByProject(db, projectId);
        case 'lore':
            return await loreDB.getLoreEntriesByProject(db, projectId);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function getTemplateByType(
    projectId: string,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await templatesDB.getTemplateByProjectAndType(
                db,
                projectId,
                'character'
            );
        case 'location':
            return await templatesDB.getTemplateByProjectAndType(
                db,
                projectId,
                'location'
            );
        case 'organization':
            return await templatesDB.getTemplateByProjectAndType(
                db,
                projectId,
                'organization'
            );
        case 'item':
            return await templatesDB.getTemplateByProjectAndType(
                db,
                projectId,
                'item'
            );
        case 'lore':
            return await templatesDB.getTemplateByProjectAndType(
                db,
                projectId,
                'lore'
            );
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function createEntity(
    entityTemplate: NewEntityTemplate,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await templatesDB.createTemplate(db, entityTemplate);
        case 'location':
            return await templatesDB.createTemplate(db, entityTemplate);
        case 'organization':
            return await templatesDB.createTemplate(db, entityTemplate);
        case 'item':
            return await templatesDB.createTemplate(db, entityTemplate);
        case 'lore':
            return await templatesDB.createTemplate(db, entityTemplate);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function updateEntity(
    entityId: string,
    entityTemplate: NewEntityTemplate,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await templatesDB.updateTemplate(
                db,
                entityId,
                entityTemplate
            );
        case 'location':
            return await templatesDB.updateTemplate(
                db,
                entityId,
                entityTemplate
            );
        case 'organization':
            return await templatesDB.updateTemplate(
                db,
                entityId,
                entityTemplate
            );
        case 'item':
            return await templatesDB.updateTemplate(
                db,
                entityId,
                entityTemplate
            );
        case 'lore':
            return await templatesDB.updateTemplate(
                db,
                entityId,
                entityTemplate
            );
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function createCompendium(
    entityData: Character | Location | Organization | Item | LoreEntry,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.createCharacter(
                db,
                entityData as Character
            );
        case 'location':
            return await locationDB.createLocation(db, entityData as Location);
        case 'organization':
            return await organizationDB.createOrganization(
                db,
                entityData as Organization
            );
        case 'item':
            return await itemDB.createItem(db, entityData as Item);
        case 'lore':
            return await loreDB.createLoreEntry(db, entityData as LoreEntry);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}
async function updateCompendium(
    id: string,
    entityData: Character | Location | Organization | Item | LoreEntry,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.updateCharacter(
                db,
                id,
                entityData as Character
            );
        case 'location':
            return await locationDB.updateLocation(
                db,
                id,
                entityData as Location
            );
        case 'organization':
            return await organizationDB.updateOrganization(
                db,
                id,
                entityData as Organization
            );
        case 'item':
            return await itemDB.updateItem(db, id, entityData as Item);
        case 'lore':
            return await loreDB.updateLoreEntry(
                db,
                id,
                entityData as LoreEntry
            );
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function getCompendiumById(id: string, baseType?: CompendiumCategory) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.getCharacterById(db, id);
        case 'location':
            return await locationDB.getLocationById(db, id);
        case 'organization':
            return await organizationDB.getOrganizationById(db, id);
        case 'item':
            return await itemDB.getItemById(db, id);
        case 'lore':
            return await loreDB.getLoreEntryById(db, id);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function getCompendiumByProjectId(
    projecIid: string,
    baseType?: CompendiumCategory
) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.getCharactersByProject(db, projecIid);
        case 'location':
            return await locationDB.getLocationsByProject(db, projecIid);
        case 'organization':
            return await organizationDB.getOrganizationsByProject(
                db,
                projecIid
            );
        case 'item':
            return await itemDB.getItemsByProject(db, projecIid);
        case 'lore':
            return await loreDB.getLoreEntriesByProject(db, projecIid);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}

async function deleteCompendium(id: string, baseType?: CompendiumCategory) {
    // If baseType is provided, route query to specific category tables/handlers
    switch (baseType) {
        case 'character':
            return await characterDB.deleteCharacter(db, id);
        case 'location':
            return await locationDB.deleteLocation(db, id);
        case 'organization':
            return await organizationDB.deleteOrganization(db, id);
        case 'item':
            return await itemDB.deleteItem(db, id);
        case 'lore':
            return await loreDB.deleteLoreEntry(db, id);
        default:
            // Fallback if baseType is omitted: query unified entities table or search across categories
            return null;
    }
}
