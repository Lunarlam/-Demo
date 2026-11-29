import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { AppError } from '../lib/contracts';
import { exec, one, tx } from './db';
import { publicEndpoint } from './model-network';
import { safeMcpUrl, openMcp, type McpEndpoint } from '../agent/mcp-client';
import { preset, type ConnectorInput, type ConnectorStatus, type ConnectorTestResult, type ConnectorPreset } from '../lib/connectors';

interface SavedConnector { presetId: string; token: string; customUrl: string; }
interface Resolved { preset: ConnectorPreset; token: string; customUrl: string; }

let tableReady = false;
function table() {
  if (tableReady) return;
  exec('CREATE TABLE IF NOT EXISTS connector_settings (owner TEXT PRIMARY KEY REFERENCES sessions(id), cipher TEXT NOT NULL, updated INTEGER NOT NULL)');
  tableReady = true;
}

/** Separate key file from model secrets; AAD scopes ciphertext to one browser session. */
function encryptionKey() {
  const directory = dirname(resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH || '.data/builder.sqlite'));
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, 'connector-secrets.key');
  try { writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 }); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
  chmodSync(file, 0o600);
  const key = readFileSync(file);
  if (key.length !== 32) throw new AppError('连接器加密配置损坏', 503);
  return key;
}

function seal(value: SavedConnector, scope: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(scope));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(b => b.toString('base64')).join('.');
}

function open(value: string, scope: string): SavedConnector {
  try {
    const [iv, tag, encrypted] = value.split('.').map(s => Buffer.from(s, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv);
    decipher.setAAD(Buffer.from(scope));
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
  } catch { throw new AppError('无法读取连接器密钥，请重新配置', 503); }
}

function saved(owner: string): SavedConnector | null {
  table();
  const row = one<{ cipher: string }>('SELECT cipher FROM connector_settings WHERE owner=?', owner);
  return row ? open(row.cipher, 'connector:' + owner) : null;
}

function resolveConfig(input: ConnectorInput | undefined, existing: SavedConnector | null): Resolved {
  const id = input?.connector || existing?.presetId;
  const found = preset(id || '');
  if (!found) throw new AppError('未知连接器');
  const fresh = (input?.token ?? '').trim();
  const token = fresh || existing?.token || '';
  const customUrl = (input?.customUrl ?? '').trim() || existing?.customUrl || '';
  if (existing && existing.presetId !== found.id && !fresh) throw new AppError('切换连接器时请重新输入 Token，避免旧密钥发送到新服务');
  if (found.id === 'custom' && existing?.customUrl && customUrl !== existing.customUrl && !fresh) throw new AppError('修改自定义端点时请重新输入 Token');
  if (found.id === 'custom' && !customUrl) throw new AppError('请填写自定义 MCP 端点 URL');
  if (found.auth !== 'none' && !token) throw new AppError('请填写该连接器的 Token');
  return { preset: found, token, customUrl };
}

async function buildEndpoint(c: Resolved): Promise<McpEndpoint> {
  const p = c.preset;
  let url: string;
  if (p.id === 'custom') {
    const validated = await publicEndpoint(c.customUrl);
    url = validated.url.toString();
  } else {
    const raw = p.auth === 'query' ? p.url.replace('${TOKEN}', encodeURIComponent(c.token)) : p.url;
    url = await safeMcpUrl(raw, p.auth === 'query');
  }
  const headers: Record<string, string> = {};
  if (p.auth === 'bearer' && c.token) headers.Authorization = 'Bearer ' + c.token;
  return { url, headers, label: p.name };
}

export function connectorStatus(owner: string): ConnectorStatus {
  const value = saved(owner);
  if (!value) return { configured: false, connector: null, name: null, hasToken: false, note: null };
  const p = preset(value.presetId);
  return { configured: true, connector: value.presetId, name: p?.name || value.presetId, hasToken: !!value.token, note: p?.note || null };
}

export async function saveConnector(owner: string, input: ConnectorInput): Promise<ConnectorStatus> {
  const config = resolveConfig(input, saved(owner));
  await buildEndpoint(config); // validate URL/DNS before persisting anything
  const value: SavedConnector = { presetId: config.preset.id, token: config.token, customUrl: config.customUrl };
  tx(() => {
    table();
    exec('INSERT INTO connector_settings(owner,cipher,updated) VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET cipher=excluded.cipher,updated=excluded.updated', owner, seal(value, 'connector:' + owner), Date.now());
  });
  return connectorStatus(owner);
}

export function clearConnector(owner: string): ConnectorStatus {
  table();
  exec('DELETE FROM connector_settings WHERE owner=?', owner);
  return connectorStatus(owner);
}

const probes = new Map<string, number>();
export async function testConnector(owner: string, input: ConnectorInput): Promise<ConnectorTestResult> {
  const now = Date.now();
  if (now - (probes.get(owner) || 0) < 3000) throw new AppError('请稍后再测试连接', 429);
  probes.set(owner, now);
  const config = resolveConfig(input, saved(owner));
  const session = await openMcp(await buildEndpoint(config));
  return { ok: true, server: session.server, tools: session.tools.slice(0, 20).map(t => ({ name: t.name, description: t.description.slice(0, 160) })) };
}

/** Used by the worker. Never returns a token to the browser. */
export async function runConnectorEndpoint(owner: string): Promise<McpEndpoint | null> {
  try {
    const existing = saved(owner);
    if (!existing) return null;
    return await buildEndpoint(resolveConfig(undefined, existing));
  } catch { return null; }
}
