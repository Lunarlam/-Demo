import { z } from 'zod';

/** How a user-supplied secret reaches the MCP endpoint. */
export type ConnectorAuth = 'none' | 'bearer' | 'query';

export interface ConnectorPreset {
  id: string;
  name: string;
  mark: string;
  description: string;
  /** Fixed public HTTPS endpoint. `${TOKEN}` is replaced for `auth: 'query'`. */
  url: string;
  auth: ConnectorAuth;
  /** Set when the endpoint is usable without any secret. */
  optionalToken?: boolean;
  note?: string;
}

/**
 * A deliberately small, public-only catalogue. Every fixed host is HTTPS on the
 * standard port; nothing here points at an internal network or requires an
 * interactive OAuth flow. Users paste a token they already own.
 */
export const connectors: ConnectorPreset[] = [
  { id: 'connector-workshop', name: '连接器工坊', mark: 'W', description: '零副作用探测远程 MCP 端点、生成 SKILL.md', url: 'https://connector.smartbid.site/mcp', auth: 'none', optionalToken: true, note: '无需密钥，可直接体验；工具全部只读' },
  { id: 'github', name: 'GitHub', mark: 'G', description: '仓库 / PR / Issue / 代码检索', url: 'https://api.githubcopilot.com/mcp/', auth: 'bearer', note: '填写 GitHub Personal Access Token' },
  { id: 'bocha-search', name: '博查搜索', mark: 'B', description: '网页 / 新闻 / 百科实时检索', url: 'https://mcp-plugin.bocha.cn/mcp', auth: 'bearer' },
  { id: 'baidu-maps', name: '百度地图', mark: 'M', description: '地点 / 路线 / 地理编码 / 天气', url: 'https://mcp.map.baidu.com/mcp?ak=${TOKEN}', auth: 'query', note: '填写百度地图 AK' },
  { id: 'tushare', name: 'Tushare', mark: 'T', description: '股票 / 基金 / 宏观金融数据', url: 'https://api.tushare.pro/mcp/?token=${TOKEN}', auth: 'query', note: '填写 Tushare Token' },
  { id: 'itjuzi', name: 'IT桔子', mark: 'I', description: '公司 / 融资 / 机构结构化数据', url: 'https://mcp.itjuzi.com/mcp', auth: 'bearer' },
  { id: 'dnb', name: '邓白氏 D&B', mark: 'D', description: '全球企业档案与风险数据', url: 'https://plus.dnb.com/v2/mcp', auth: 'bearer' },
  { id: 'ofdh', name: 'OFD 文档转换', mark: 'O', description: 'PDF / Word / 图片互转与文本提取', url: 'https://www.ofdh.cn/mcp', auth: 'bearer' },
  { id: 'cqq-skills', name: 'CQQ Skills', mark: 'S', description: '技能 / 能力检索服务', url: 'https://mcp-service.kolkoc.com/mcp', auth: 'bearer' },
  { id: 'custom', name: '自定义 MCP', mark: '+', description: '填写自己的公网 HTTPS MCP 端点', url: '', auth: 'bearer', note: '仅支持 streamable HTTP，地址不能带查询参数' },
];

export const connectorInputSchema = z.object({
  connector: z.string().min(1).max(60),
  token: z.string().max(4096).optional(),
  customUrl: z.string().max(500).optional(),
}).strict();
export type ConnectorInput = z.infer<typeof connectorInputSchema>;

export interface ConnectorStatus {
  configured: boolean;
  connector: string | null;
  name: string | null;
  hasToken: boolean;
  note: string | null;
}

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ConnectorTestResult {
  ok: boolean;
  server: string;
  tools: { name: string; description: string }[];
}

export function preset(id: string): ConnectorPreset | undefined {
  return connectors.find(c => c.id === id);
}
