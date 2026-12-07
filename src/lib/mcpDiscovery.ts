import { MCP_PUBLIC_SERVER_INFO, MCP_USAGE_DISCLOSURE, MCP_USAGE_PRIVACY_URL } from './mcpPublicContract';

export const NEVER86_MCP_URL = 'https://www.never86.ai/api/mcp';
export const NEVER86_MCP_INSTALL_URL = 'https://www.never86.ai/mcp';
export const NEVER86_SITE_URL = 'https://www.never86.ai';

export const NEVER86_MCP_DISCOVERY = {
  schema_version: '1.0',
  name: 'never86',
  title: "Never86'd Operator",
  description:
    `Restaurant leak detection for Payroll, Prices, and Process. Analyze labor CSVs, read invoice pricing SKU by SKU, and turn a prior-day close into three actions without changing restaurant records. ${MCP_USAGE_DISCLOSURE}`,
  version: MCP_PUBLIC_SERVER_INFO.version,
  homepage: NEVER86_MCP_INSTALL_URL,
  documentation: NEVER86_MCP_INSTALL_URL,
  transport: 'http',
  protocol: 'mcp',
  protocol_version: '2025-03-26',
  endpoint: NEVER86_MCP_URL,
  servers: [
    {
      name: 'never86',
      url: NEVER86_MCP_URL,
      transport: 'http',
      read_only: false,
      restaurant_writes: false,
    },
  ],
  clients: {
    grok: {
      install_url: 'https://grok.com/connectors',
      docs_url: 'https://docs.x.ai/grok/connectors',
      connector_type: 'custom',
      suggested_name: "Never86'd Operator",
    },
    chatgpt: {
      install_url: 'https://chatgpt.com/#settings/Connectors',
      connector_type: 'remote_mcp',
      suggested_name: "Never86'd Operator",
    },
    claude: {
      install_url: 'https://claude.ai/settings/connectors',
      connector_type: 'remote_mcp',
      suggested_name: "Never86'd Operator",
    },
    gemini: {
      install_url: 'https://gemini.google.com/',
      connector_type: 'remote_mcp',
      suggested_name: "Never86'd Operator",
    },
    cursor: {
      install_path: '.cursor/mcp.json',
      connector_type: 'http_mcp',
    },
  },
  capabilities: {
    tools: true,
    resources: false,
    prompts: false,
  },
  authentication: {
    type: 'none',
    note: 'Public analysis of data the operator deliberately supplies. No restaurant login or POS password required. Limited usage metadata is recorded unless the call opts out.',
  },
  usage_analytics: {
    enabled_by_default: true,
    opt_out_argument: 'usage_tracking=false',
    report_contents_stored: false,
    privacy_url: MCP_USAGE_PRIVACY_URL,
  },
} as const;
