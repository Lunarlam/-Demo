import { one } from '../server/db';
import { AppError } from '../lib/contracts';
import { runConnectorEndpoint } from '../server/connector-settings';
import { openMcp, callMcp, type McpSession } from './mcp-client';

export interface InjectedTools {
  definitions: { name: string; description: string; parameters: Record<string, unknown> }[];
  call(name: string, args: unknown): Promise<unknown>;
}

const empty: InjectedTools = { definitions: [], call: async () => { throw new AppError('未连接外部工具'); } };
const slug = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);

function schema(input: Record<string, unknown>): Record<string, unknown> {
  const output = { ...input };
  delete output.$schema;
  return output.type === 'object' ? output : { type: 'object', properties: {} };
}

/**
 * Resolve the session's connector, discover its tools and expose them to the
 * builder loop. Any failure — missing token, offline host, bad schema — must
 * degrade to "no external tools" so generation never depends on a third party.
 */
export async function connectorTools(projectId: string): Promise<InjectedTools> {
  try {
    const owner = one<{ owner: string }>('SELECT owner FROM projects WHERE id=?', projectId)?.owner;
    if (!owner) return empty;
    const endpoint = await runConnectorEndpoint(owner);
    if (!endpoint) return empty;
    const session: McpSession = await openMcp(endpoint);
    const names = new Map<string, string>();
    const definitions = session.tools.slice(0, 8).map(tool => {
      const name = ('mcp_' + slug(session.server) + '_' + slug(tool.name)).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      names.set(name, tool.name);
      return {
        name,
        description: ('[外部 MCP · ' + endpoint.label + '] ' + tool.description).slice(0, 600),
        parameters: schema(tool.inputSchema),
      };
    });
    return {
      definitions,
      call: async (name, args) => {
        const original = names.get(name);
        if (!original) throw new AppError('未知外部工具');
        return callMcp(session, original, args);
      },
    };
  } catch {
    return empty;
  }
}
