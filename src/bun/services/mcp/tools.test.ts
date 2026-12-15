import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mcpServer } from './server';
import './tools.js';

async function runTest() {
    console.log('🧪 Starting MCP Tool Test...');

    const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();

    const client = new Client({
        name: 'test-harness',
        version: '1.0.0',
    });

    await mcpServer.connect(serverTransport);
    await client.connect(clientTransport);

    const toolsList = await client.listTools();
    console.log();
    console.log(
        '📦 Registered Tools:',
        toolsList.tools.map((t) => t.name)
    );
    console.log();
    console.log('🚀 Invoking "create_entry"...');
    const result = await client.callTool({
        name: 'create_entity',
        arguments: {
            projectId: crypto.randomUUID().split('-')[0],
            baseType: 'character',
            name: 'cena',
        },
    });
    console.log();
    console.log('✅ Result from Tool:', JSON.stringify(result, null, 2));
    process.exit(0);
}

runTest().catch((error) => {
    console.log();
    console.error('❌ Test failed:', error);
    process.exit(1);
});
