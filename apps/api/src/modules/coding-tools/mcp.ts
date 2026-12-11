import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { CATALOG_TOOLS, type CatalogLookups, createCatalogTools } from '../chat/tools';

export const MCP_INSTRUCTIONS =
  "Omniop's catalogue of AI models, refreshed daily from public sources: prices in USD per 1 million tokens, context windows and abilities, each with its status, sources and the date it was checked. Quote facts with their source and date, use estimate_cost for any cost, and never rank models by quality from this data: it has none.";

/**
 * Omniop as a Model Context Protocol server, so coding tools (Claude Code, Cursor, Codex) can
 * look models up and work costs out. It offers the same read-only catalogue tools as the chat,
 * validated and size-limited in the same place. No AI is called, so it spends nothing.
 */
export function createMcpServer(lookups: CatalogLookups, version: string): Server {
  const run = createCatalogTools(lookups);
  const server = new Server(
    { name: 'omniop', title: 'Omniop', version },
    { capabilities: { tools: {} }, instructions: MCP_INSTRUCTIONS },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: CATALOG_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.parameters as { type: 'object'; [key: string]: unknown },
      annotations: { readOnlyHint: true, openWorldHint: false },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const text = await run({
      id: 'mcp',
      name: request.params.name,
      args: request.params.arguments ?? {},
    });
    const failed = (JSON.parse(text) as { error?: unknown }).error !== undefined;
    return { content: [{ type: 'text' as const, text }], ...(failed ? { isError: true } : {}) };
  });

  return server;
}
