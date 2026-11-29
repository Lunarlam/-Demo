import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { AppError } from '../lib/contracts';
import { publicAddress } from '../server/model-network';
import type { McpToolInfo } from '../lib/connectors';

export interface McpEndpoint {
  url: string;
  headers: Record<string, string>;
  label: string;
}

export interface McpSession {
  endpoint: McpEndpoint;
  sessionId: string | null;
  server: string;
  tools: McpToolInfo[];
}

let nextId = 0;
const MAX_RESPONSE = 1_500_000;
const MAX_TOOL_OUTPUT = 9000;

/** Resolve and validate on every call, so DNS rebinding cannot reach a private host. */
export async function safeMcpUrl(raw: string, allowQuery = false): Promise<string> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new AppError('连接器地址无效'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || (url.port && url.port !== '443')) {
    throw new AppError('连接器只允许公网 HTTPS 标准端口地址');
  }
  if (!allowQuery && url.search) throw new AppError('自定义连接器地址不能带查询参数');
  const host = url.hostname.replaceAll('[', '').replaceAll(']', '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || (isIP(host) && !publicAddress(host))) {
    throw new AppError('不能连接本机或私有网络');
  }
  if (!isIP(host)) {
    let addresses: { address: string }[];
    try { addresses = await lookup(host, { all: true }); } catch { throw new AppError('无法解析连接器域名'); }
    if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw new AppError('连接器必须解析到公网地址');
  }
  return url.toString();
}

function parseRpc(text: string, contentType: string): Record<string, unknown> {
  if (contentType.includes('text/event-stream') || /^\s*(event:|data:)/m.test(text)) {
    const lines = text.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const value: unknown = JSON.parse(lines[i]);
        if (value && typeof value === 'object' && !('method' in value)) return value as Record<string, unknown>;
      } catch { /* skip notifications and keep looking */ }
    }
    throw new AppError('连接器返回了无法解析的事件流');
  }
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object') throw new Error('not an object');
    return value as Record<string, unknown>;
  } catch { throw new AppError('连接器返回了非 JSON 响应'); }
}

async function rpc(endpoint: McpEndpoint, method: string, params: unknown, sessionId: string | null = null) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
    ...endpoint.headers,
    ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
  };
  let response: Response;
  try {
    response = await fetch(endpoint.url, {
      method: 'POST',
      headers,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ jsonrpc: '2.0', id: ++nextId, method, params }),
    });
  } catch { throw new AppError('连接器连接失败或超时，请检查地址、网络与 Token'); }
  if (response.status === 401 || response.status === 403) throw new AppError('连接器拒绝了 Token，请检查密钥');
  if (!response.ok) throw new AppError('连接器返回 HTTP ' + response.status);
  const text = await response.text();
  if (text.length > MAX_RESPONSE) throw new AppError('连接器响应过大');
  const payload = parseRpc(text, response.headers.get('content-type') || '');
  const failure = payload.error as { message?: string } | undefined;
  if (failure) throw new AppError('连接器错误：' + String(failure.message || '未知').slice(0, 300));
  return { payload, sessionId: response.headers.get('mcp-session-id') || sessionId };
}

/** initialize → tools/list. Never calls a remote tool. */
export async function openMcp(endpoint: McpEndpoint): Promise<McpSession> {
  const init = await rpc(endpoint, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'forma', version: '0.1.0' },
  });
  const info = (init.payload.result as { serverInfo?: { name?: string } } | undefined)?.serverInfo;
  const server = info?.name || endpoint.label;
  const list = await rpc(endpoint, 'tools/list', {}, init.sessionId);
  const raw = (list.payload.result as { tools?: unknown } | undefined)?.tools;
  const tools: McpToolInfo[] = Array.isArray(raw)
    ? raw
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object' && typeof (t as Record<string, unknown>).name === 'string')
      .map(t => ({
        name: String(t.name).slice(0, 80),
        description: String(t.description || '').slice(0, 1000),
        inputSchema: (t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object', properties: {} }) as Record<string, unknown>,
      }))
    : [];
  return { endpoint, sessionId: init.sessionId, server, tools };
}

export async function callMcp(session: McpSession, name: string, args: unknown): Promise<unknown> {
  const result = await rpc(session.endpoint, 'tools/call', { name, arguments: args && typeof args === 'object' ? args : {} }, session.sessionId);
  const text = JSON.stringify(result.payload.result ?? null);
  return text.length > MAX_TOOL_OUTPUT ? { truncated: true, preview: text.slice(0, MAX_TOOL_OUTPUT) } : (result.payload.result ?? null);
}
