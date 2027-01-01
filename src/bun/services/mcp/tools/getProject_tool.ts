import z from 'zod';
import { db } from '@/bun/electrobun/db';
import { mcpServer } from '@/bun/services/mcp/server';
import * as projectDB from '../../../database/tables/projects'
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