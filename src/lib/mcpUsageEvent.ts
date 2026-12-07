import { createHmac, randomUUID } from 'node:crypto';

export type McpUsageCategory = 'analysis' | 'knowledge' | 'setup';
export type McpUsageOutcome = 'success' | 'needs_input' | 'tool_error' | 'protocol_error';
export type McpUsageSourceEvidence = 'openai_metadata' | 'unknown';
export type McpUsageEnvironment = 'production' | 'preview' | 'development';
export type McpUsageExclusionReason = 'owner_session' | 'authenticated_test';

/** Deliberately closed: arbitrary tool names and privacy-control calls are not logged. */
export const MCP_USAGE_TOOL_CATEGORIES = {
  get_operator_system: 'knowledge',
  get_operator_logic: 'knowledge',
  get_3p_audit_logic: 'knowledge',
  list_answers: 'knowledge',
  list_free_agents: 'knowledge',
  list_agent_jobs: 'knowledge',
  list_specialists: 'knowledge',
  analyze_labor: 'analysis',
  analyze_beverage: 'analysis',
  analyze_vendor_prices: 'analysis',
  build_action_shift: 'analysis',
  convert_uom: 'analysis',
  analyze_recipe_cost: 'analysis',
  ask_pour_standards: 'setup',
  declare_pour_standards: 'setup',
  ask_fountain_standards: 'setup',
} as const satisfies Record<string, McpUsageCategory>;

export type McpUsageToolName = keyof typeof MCP_USAGE_TOOL_CATEGORIES;

/** This is the complete persistence allowlist. Never attach a request or result. */
export interface McpUsageEvent {
  id: string;
  occurredAt: string;
  toolName: McpUsageToolName;
  category: McpUsageCategory;
  outcome: McpUsageOutcome;
  completedAnalysis: boolean;
  subjectHash: string | null;
  sessionHash: string | null;
  /** Client metadata is a correlation hint, not authenticated origin or user identity. */
  sourceEvidence: McpUsageSourceEvidence;
  hashVersion: string;
  exclusionReason: McpUsageExclusionReason | null;
  environment: McpUsageEnvironment;
  durationMs: number;
}

export interface McpUsageEventContext {
  environment: McpUsageEnvironment;
  /** Server-generated event ID, never an untrusted JSON-RPC request ID. */
  id?: string;
  occurredAt?: string;
  now?: () => Date;
  /** Dedicated server secret, at least 32 UTF-8 bytes. No raw-ID fallback. */
  hmacSecret?: string | null;
  hashVersion?: string;
  durationMs?: number;
  /** Set only after server-side owner-session or test-credential verification. */
  exclusionReason?: McpUsageExclusionReason | null;
  globalPrivacyControl?: boolean;
}

type JsonObject = Record<string, unknown>;
const MAX_IDENTITY_LENGTH = 1024;
const MAX_RESULT_TEXT_LENGTH = 2_000_000;
const MAX_RESULT_BLOCKS = 8;

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : null;
}

function identity(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > MAX_IDENTITY_LENGTH) return null;
  if (value.trim() !== value || /[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}

function usableSecret(secret: string | null | undefined): secret is string {
  return typeof secret === 'string' && secret.trim().length > 0
    && Buffer.byteLength(secret, 'utf8') >= 32;
}

function version(value: string | undefined): string {
  return value && /^[a-zA-Z0-9_-]{1,32}$/.test(value) ? value : 'v1';
}

/** Domain separation prevents a session ID and user ID with the same bytes colliding. */
export function hashMcpUsageIdentity(
  value: unknown,
  kind: 'subject' | 'session',
  secret: string | null | undefined,
  hashVersion = 'v1',
): string | null {
  const validIdentity = identity(value);
  if (!validIdentity || !usableSecret(secret)) return null;
  return createHmac('sha256', secret)
    .update(`never86:mcp-usage\0${version(hashVersion)}\0${kind}\0${validIdentity}`)
    .digest('hex');
}

function categoryFor(toolName: McpUsageToolName, args: JsonObject | null): McpUsageCategory {
  if (toolName === 'convert_uom' && args?.op === 'knowledge') return 'knowledge';
  if (toolName === 'analyze_recipe_cost' && args?.mode === 'knowledge') return 'knowledge';
  if (toolName === 'convert_uom' && args?.op === 'cup_service') return 'setup';
  return MCP_USAGE_TOOL_CATEGORIES[toolName];
}

/** Only inspect result-envelope status fields, never user rows or free-text warnings. */
function statusObjects(payload: JsonObject): JsonObject[] {
  const statuses = [payload];
  for (const key of ['report', 'result', 'standards', 'memoryProposal']) {
    const nested = object(payload[key]);
    if (nested) statuses.push(nested);
  }
  return statuses;
}

function normalizedStatus(value: unknown): string {
  return typeof value === 'string' && value.length <= 64
    ? value.trim().toLowerCase().replace(/[_-]+/g, ' ')
    : '';
}

function needsInput(payload: JsonObject): boolean {
  return statusObjects(payload).some((status) => (
    normalizedStatus(status.evidenceState) === 'missing evidence'
    || normalizedStatus(status.phase) === 'ask'
    || ['missing', 'needs input', 'awaiting input'].includes(normalizedStatus(status.status))
  ));
}

function hasToolError(payload: JsonObject): boolean {
  return statusObjects(payload).some((status) => status.ok === false || status.isError === true);
}

/** Decode locally for classification only; these values are never copied into the event. */
function payloadsFrom(result: JsonObject): JsonObject[] {
  const payloads: JsonObject[] = [];
  const structured = object(result.structuredContent);
  if (structured) payloads.push(structured);
  if (!Array.isArray(result.content)) return payloads;
  for (const blockValue of result.content.slice(0, MAX_RESULT_BLOCKS)) {
    const block = object(blockValue);
    if (block?.type !== 'text' || typeof block.text !== 'string'
      || block.text.length > MAX_RESULT_TEXT_LENGTH) continue;
    try {
      const parsed = object(JSON.parse(block.text));
      if (parsed) payloads.push(parsed);
    } catch {
      // Plain-text results are allowed, but do not establish completed analysis.
    }
  }
  return payloads;
}

function classifyResponse(response: unknown): {
  outcome: McpUsageOutcome;
  hasAnalysisPayload: boolean;
} {
  const envelope = object(response);
  if (!envelope || envelope.jsonrpc !== '2.0' || Object.hasOwn(envelope, 'error')) {
    return { outcome: 'protocol_error', hasAnalysisPayload: false };
  }
  const result = object(envelope.result);
  if (!result) return { outcome: 'protocol_error', hasAnalysisPayload: false };
  if (result.isError === true) return { outcome: 'tool_error', hasAnalysisPayload: false };
  if (!Array.isArray(result.content) && !object(result.structuredContent)) {
    return { outcome: 'protocol_error', hasAnalysisPayload: false };
  }
  const payloads = payloadsFrom(result);
  if (payloads.some(hasToolError)) return { outcome: 'tool_error', hasAnalysisPayload: false };
  if (payloads.some(needsInput)) return { outcome: 'needs_input', hasAnalysisPayload: false };
  return { outcome: 'success', hasAnalysisPayload: payloads.length > 0 };
}

/**
 * Build one metadata-only event for an already executed, allowlisted tools/call.
 * A batch must be split by the caller. Discovery/initialization are not usage.
 * Client-provided metadata never supplies authorization or internal exclusions.
 */
export function buildMcpUsageEvent(
  request: unknown,
  response: unknown,
  context: McpUsageEventContext,
): McpUsageEvent | null {
  const call = object(request);
  if (call?.method !== 'tools/call') return null;
  const params = object(call.params);
  const name = params?.name;
  if (typeof name !== 'string' || !Object.hasOwn(MCP_USAGE_TOOL_CATEGORIES, name)) return null;
  const toolName = name as McpUsageToolName;
  const args = object(params?.arguments);
  const meta = object(params?._meta);
  if (context.globalPrivacyControl === true || meta?.['never86/usageOptOut'] === true
    || args?.usage_tracking === false) return null;

  const at = context.occurredAt === undefined
    ? (context.now ?? (() => new Date()))()
    : new Date(context.occurredAt);
  if (!Number.isFinite(at.getTime())) return null;
  const subject = identity(meta?.['openai/subject']);
  const session = identity(meta?.['openai/session']);
  const hashVersion = usableSecret(context.hmacSecret) ? version(context.hashVersion) : 'unavailable';
  const category = categoryFor(toolName, args);
  const { outcome, hasAnalysisPayload } = classifyResponse(response);
  const exclusionReason = context.exclusionReason === 'owner_session'
    || context.exclusionReason === 'authenticated_test' ? context.exclusionReason : null;
  const environment = context.environment === 'production' || context.environment === 'preview'
    ? context.environment : 'development';
  const duration = context.durationMs;

  return {
    id: context.id ?? randomUUID(),
    occurredAt: at.toISOString(),
    toolName,
    category,
    outcome,
    completedAnalysis: category === 'analysis' && outcome === 'success' && hasAnalysisPayload,
    subjectHash: hashMcpUsageIdentity(subject, 'subject', context.hmacSecret, hashVersion),
    sessionHash: hashMcpUsageIdentity(session, 'session', context.hmacSecret, hashVersion),
    sourceEvidence: subject || session ? 'openai_metadata' : 'unknown',
    hashVersion,
    exclusionReason,
    environment,
    durationMs: typeof duration === 'number' && Number.isFinite(duration)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.round(duration)))
      : 0,
  };
}
