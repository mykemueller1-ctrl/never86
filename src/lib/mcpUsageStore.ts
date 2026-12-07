import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import type { McpUsageEvent } from './mcpUsageEvent';

export const MCP_USAGE_RETENTION_DAYS = 90;
const DAY_MS = 86_400_000;
export const MCP_USAGE_EXCLUSION_REASONS = ['owner', 'team', 'ctap', 'test'] as const;
export type McpUsageExclusionReason = typeof MCP_USAGE_EXCLUSION_REASONS[number];
export type McpUsageExecutor = (query: SQL) => Promise<{ rows: Record<string, unknown>[] }>;
const executeDefault: McpUsageExecutor = (query) => db.execute(query);

export class McpUsageUnavailableError extends Error {
  constructor() { super('Usage records are currently unavailable. No count can be verified.'); }
}
export class McpUsageInputError extends Error {}

export type McpUsageTotals = {
  recordedCalls: number;
  successfulCalls: number;
  completedAnalyses: number;
  includedCompletedAnalyses: number;
  distinctObservedSubjects: number;
  unknownIdentityCompletedAnalyses: number;
  excludedCalls: number;
  excludedCompletedAnalyses: number;
  needsInput: number;
  errors: number;
  nonProductionCalls: number;
};
export type McpUsageToolRow = {
  toolName: string; category: string; calls: number; successfulCalls: number;
  completedAnalyses: number; includedCompletedAnalyses: number;
  excludedCompletedAnalyses: number; needsInput: number; errors: number;
};
export type McpUsageSubjectRow = {
  subjectHash: string; hashVersion: string; label: string; firstSeenAt: string; lastSeenAt: string;
  successfulCalls: number; completedAnalyses: number; includedCompletedAnalyses: number;
  exclusionReason: McpUsageExclusionReason | null;
  recordedExclusions: string[];
  events: { occurredAt: string; toolName: string; outcome: string; exclusionReason: string | null }[];
};
export type McpUsageReport = {
  available: true;
  trackingEnabled: boolean;
  identityHashingConfigured: boolean;
  generatedAt: string; since: string; until: string;
  trackingStartedAt: string | null;
  trackingStartBasis: 'configured' | 'first_recorded_event' | 'not_observed';
  firstRecordedAt: string | null; lastRecordedAt: string | null;
  observedPeople: null; externalOperators: null;
  totals: McpUsageTotals; tools: McpUsageToolRow[]; subjects: McpUsageSubjectRow[];
  recentEvents: {
    id: string; occurredAt: string; toolName: string; subjectHash: string | null;
    sourceEvidence: string; outcome: string; exclusionReason: string | null; environment: string;
  }[];
  subjectRowsLimited: boolean;
  recentExclusionChanges: { subjectHash: string; label: string; action: string; reason: string | null; createdAt: string }[];
  limitations: string[];
};
export type McpUsageRangeInput = { since?: string; until?: string; now?: Date };

function iso(value: unknown): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function mcpUsageRange(input: McpUsageRangeInput = {}) {
  const now = input.now ?? new Date();
  const until = input.until ? new Date(input.until) : now;
  const since = input.since ? new Date(input.since) : new Date(until.getTime() - 30 * DAY_MS);
  if (!Number.isFinite(since.getTime()) || !Number.isFinite(until.getTime())) {
    throw new McpUsageInputError('Use valid ISO dates for since and until.');
  }
  if (since >= until || until.getTime() > now.getTime() + 60_000) {
    throw new McpUsageInputError('The reporting window must end after it starts and cannot be in the future.');
  }
  if (until.getTime() - since.getTime() > MCP_USAGE_RETENTION_DAYS * DAY_MS ||
      since.getTime() < now.getTime() - MCP_USAGE_RETENTION_DAYS * DAY_MS - 60_000) {
    throw new McpUsageInputError('Choose a reporting window within the last 90 days.');
  }
  return { since: since.toISOString(), until: until.toISOString(), now: now.toISOString() };
}

/** Metadata only. Explicit column mapping prevents accidental payload persistence. */
export async function recordMcpUsageEvent(event: McpUsageEvent, execute: McpUsageExecutor = executeDefault): Promise<void> {
  await execute(sql`
    insert into mcp_usage_events
      (id, occurred_at, tool_name, category, outcome, completed_analysis, subject_hash,
       session_hash, source_evidence, hash_version, exclusion_reason, environment, duration_ms)
    values (${event.id}::uuid, ${event.occurredAt}::timestamptz, ${event.toolName}, ${event.category},
      ${event.outcome}, ${event.completedAnalysis}, ${event.subjectHash}, ${event.sessionHash},
      ${event.sourceEvidence}, ${event.hashVersion}, ${event.exclusionReason}, ${event.environment}, ${event.durationMs})
    on conflict (id) do nothing
  `);
}

export function mcpUsageReportQuery(since: string, until: string): SQL {
  return sql`
    with scoped as (
      select e.*, x.reason as manual_exclusion,
        coalesce(e.exclusion_reason, x.reason) as effective_exclusion
      from mcp_usage_events e
      left join mcp_usage_exclusions x on x.subject_hash = e.subject_hash
      where e.occurred_at >= ${since}::timestamptz and e.occurred_at < ${until}::timestamptz
    ), production as (
      select * from scoped where environment = 'production'
    ), subject_summary as (
      select subject_hash, hash_version, min(occurred_at) as first_seen, max(occurred_at) as last_seen,
        count(*) filter (where outcome = 'success')::int as successful_calls,
        count(*) filter (where completed_analysis)::int as completed_analyses,
        count(*) filter (where completed_analysis and effective_exclusion is null)::int as included_completed,
        max(manual_exclusion) as manual_exclusion,
        coalesce(jsonb_agg(distinct exclusion_reason) filter (where exclusion_reason is not null), '[]'::jsonb) as recorded_exclusions
      from production where subject_hash is not null group by subject_hash, hash_version
    ), subject_details as (
      select ss.*, (
        select coalesce(jsonb_agg(jsonb_build_object(
          'occurredAt', item.occurred_at, 'toolName', item.tool_name,
          'outcome', item.outcome, 'exclusionReason', item.effective_exclusion
        ) order by item.occurred_at desc), '[]'::jsonb)
        from (select * from production p where p.subject_hash = ss.subject_hash
          and p.hash_version = ss.hash_version order by p.occurred_at desc limit 5) item
      ) as events
      from subject_summary ss order by last_seen desc limit 50
    ), tool_summary as (
      select tool_name, category, count(*)::int as calls,
        count(*) filter (where outcome = 'success')::int as successful_calls,
        count(*) filter (where completed_analysis)::int as completed_analyses,
        count(*) filter (where completed_analysis and effective_exclusion is null)::int as included_completed,
        count(*) filter (where completed_analysis and effective_exclusion is not null)::int as excluded_completed,
        count(*) filter (where outcome = 'needs_input')::int as needs_input,
        count(*) filter (where outcome in ('tool_error', 'protocol_error'))::int as errors
      from production group by tool_name, category
    )
    select
      (select min(occurred_at) from mcp_usage_events where environment = 'production') as first_recorded_at,
      (select max(occurred_at) from mcp_usage_events where environment = 'production') as last_recorded_at,
      (select count(*)::int from subject_summary) as subject_count,
      (select jsonb_build_object(
        'recordedCalls', count(*),
        'successfulCalls', count(*) filter (where outcome = 'success'),
        'completedAnalyses', count(*) filter (where completed_analysis),
        'includedCompletedAnalyses', count(*) filter (where completed_analysis and effective_exclusion is null),
        'distinctObservedSubjects', count(distinct (hash_version, subject_hash)) filter
          (where completed_analysis and effective_exclusion is null and subject_hash is not null),
        'unknownIdentityCompletedAnalyses', count(*) filter
          (where completed_analysis and effective_exclusion is null and subject_hash is null),
        'excludedCalls', count(*) filter (where effective_exclusion is not null),
        'excludedCompletedAnalyses', count(*) filter (where completed_analysis and effective_exclusion is not null),
        'needsInput', count(*) filter (where outcome = 'needs_input'),
        'errors', count(*) filter (where outcome in ('tool_error', 'protocol_error')),
        'nonProductionCalls', (select count(*) from scoped where environment <> 'production')
      ) from production) as totals,
      (select coalesce(jsonb_agg(jsonb_build_object(
        'toolName', tool_name, 'category', category, 'calls', calls, 'successfulCalls', successful_calls,
        'completedAnalyses', completed_analyses, 'includedCompletedAnalyses', included_completed,
        'excludedCompletedAnalyses', excluded_completed, 'needsInput', needs_input, 'errors', errors
      ) order by calls desc, tool_name), '[]'::jsonb) from tool_summary) as tools,
      (select coalesce(jsonb_agg(jsonb_build_object(
        'subjectHash', subject_hash, 'hashVersion', hash_version,
        'label', hash_version || ':' || left(subject_hash, 12),
        'firstSeenAt', first_seen, 'lastSeenAt', last_seen, 'successfulCalls', successful_calls,
        'completedAnalyses', completed_analyses, 'includedCompletedAnalyses', included_completed,
        'exclusionReason', manual_exclusion, 'recordedExclusions', recorded_exclusions, 'events', events
      ) order by last_seen desc), '[]'::jsonb) from subject_details) as subjects,
      (select coalesce(jsonb_agg(jsonb_build_object(
        'subjectHash', a.subject_hash, 'label', left(a.subject_hash, 12),
        'action', a.action, 'reason', a.reason, 'createdAt', a.created_at
      ) order by a.created_at desc), '[]'::jsonb)
        from (select * from mcp_usage_exclusion_audit order by created_at desc limit 20) a) as recent_exclusion_changes,
      (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'occurredAt', r.occurred_at, 'toolName', r.tool_name,
        'subjectHash', r.subject_hash, 'sourceEvidence', r.source_evidence,
        'outcome', r.outcome, 'exclusionReason', r.effective_exclusion, 'environment', r.environment
      ) order by r.occurred_at desc), '[]'::jsonb)
        from (select * from scoped order by occurred_at desc limit 20) r) as recent_events
  `;
}

export async function getMcpUsageReport(
  input: McpUsageRangeInput = {}, execute: McpUsageExecutor = executeDefault,
): Promise<McpUsageReport> {
  const range = mcpUsageRange(input);
  try {
    const result = await execute(mcpUsageReportQuery(range.since, range.until));
    const row = result.rows[0];
    if (!row?.totals) throw new McpUsageUnavailableError();
    const first = iso(row.first_recorded_at);
    const configuredStart = iso(process.env.MCP_USAGE_TRACKING_STARTED_AT);
    return {
      available: true, generatedAt: range.now, since: range.since, until: range.until,
      trackingEnabled: process.env.MCP_USAGE_ENABLED === 'true',
      identityHashingConfigured: Buffer.byteLength(process.env.MCP_USAGE_HMAC_SECRET ?? '', 'utf8') >= 32,
      trackingStartedAt: configuredStart ?? first,
      trackingStartBasis: configuredStart ? 'configured' : first ? 'first_recorded_event' : 'not_observed',
      firstRecordedAt: first, lastRecordedAt: iso(row.last_recorded_at),
      observedPeople: null, externalOperators: null,
      totals: row.totals as McpUsageTotals,
      tools: row.tools as McpUsageToolRow[], subjects: row.subjects as McpUsageSubjectRow[],
      recentEvents: row.recent_events as McpUsageReport['recentEvents'],
      subjectRowsLimited: Number(row.subject_count) > 50,
      recentExclusionChanges: row.recent_exclusion_changes as McpUsageReport['recentExclusionChanges'],
      limitations: [
        'Observed subject IDs are pseudonymous metadata, not verified people, customers, or external restaurant operators. Client metadata is not proof of authenticated OpenAI origin.',
        'Anonymous calls cannot be deduplicated into people. Unmarked owner, team, CTAP, test, scanner, and automated traffic may remain in the included counts.',
        'Only successfully recorded calls in this window are counted. Earlier use is unknown. Failed writes, outages, deletion, and retention can leave gaps; this is not a complete historical total.',
        'Reporting windows cover at most 90 days. Older records remain until the owner runs retention cleanup or a verified deletion request is fulfilled. No automatic background deletion is scheduled.',
        'Changing the hashing secret or version can split one subject into multiple observed IDs.',
      ],
    };
  } catch (error) {
    if (error instanceof McpUsageInputError) throw error;
    throw new McpUsageUnavailableError();
  }
}

export function validMcpSubjectHash(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export async function setMcpUsageExclusion(
  subjectHash: string, reason: McpUsageExclusionReason | null,
  execute: McpUsageExecutor = executeDefault,
): Promise<void> {
  if (!validMcpSubjectHash(subjectHash) || (reason !== null && !MCP_USAGE_EXCLUSION_REASONS.includes(reason))) {
    throw new McpUsageInputError('Choose an observed subject and a supported exclusion reason.');
  }
  const auditId = randomUUID();
  const statement = reason === null ? sql`
    with observed as (select ${subjectHash}::text as subject_hash
      where exists (select 1 from mcp_usage_events where subject_hash = ${subjectHash})),
    removed as (delete from mcp_usage_exclusions where subject_hash in (select subject_hash from observed) returning subject_hash),
    audit as (insert into mcp_usage_exclusion_audit (id, subject_hash, action, reason)
      select ${auditId}::uuid, subject_hash, 'include', null from observed returning id)
    select count(*)::int as changed from audit
  ` : sql`
    with observed as (select ${subjectHash}::text as subject_hash
      where exists (select 1 from mcp_usage_events where subject_hash = ${subjectHash})),
    changed as (insert into mcp_usage_exclusions (subject_hash, reason)
      select subject_hash, ${reason} from observed
      on conflict (subject_hash) do update set reason = excluded.reason, updated_at = now()
      returning subject_hash),
    audit as (insert into mcp_usage_exclusion_audit (id, subject_hash, action, reason)
      select ${auditId}::uuid, subject_hash, 'exclude', ${reason} from changed returning id)
    select count(*)::int as changed from audit
  `;
  try {
    const result = await execute(statement);
    if (Number(result.rows[0]?.changed) !== 1) throw new McpUsageInputError('That subject has not been observed in stored usage records.');
  } catch (error) {
    if (error instanceof McpUsageInputError) throw error;
    throw new McpUsageUnavailableError();
  }
}

/** Deliberate owner cleanup, also available when there are no new recorded calls. */
export async function pruneMcpUsageEvents(
  now = new Date(), execute: McpUsageExecutor = executeDefault,
): Promise<number> {
  const cutoff = new Date(now.getTime() - MCP_USAGE_RETENTION_DAYS * DAY_MS).toISOString();
  try {
    const result = await execute(sql`
      with removed as (delete from mcp_usage_events where occurred_at < ${cutoff}::timestamptz returning id)
      select count(*)::int as removed from removed
    `);
    return Number(result.rows[0]?.removed ?? 0);
  } catch { throw new McpUsageUnavailableError(); }
}

/** For a separately authenticated privacy flow. Erases only this captured pseudonym. */
export async function deleteMcpUsageForSubject(
  subjectHash: string, execute: McpUsageExecutor = executeDefault,
): Promise<number> {
  if (!validMcpSubjectHash(subjectHash)) throw new McpUsageInputError('Invalid subject.');
  try {
    const result = await execute(sql`
      with removed as (delete from mcp_usage_events where subject_hash = ${subjectHash} returning id),
      removed_exclusion as (delete from mcp_usage_exclusions where subject_hash = ${subjectHash} returning subject_hash),
      removed_audit as (delete from mcp_usage_exclusion_audit where subject_hash = ${subjectHash} returning id)
      select count(*)::int as removed from removed
    `);
    return Number(result.rows[0]?.removed ?? 0);
  } catch { throw new McpUsageUnavailableError(); }
}
