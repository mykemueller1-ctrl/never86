import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { PgDialect } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { McpUsageEvent } from './mcpUsageEvent';
import {
  deleteMcpUsageForSubject, getMcpUsageReport, McpUsageInputError, McpUsageUnavailableError,
  mcpUsageRange, pruneMcpUsageEvents, recordMcpUsageEvent, setMcpUsageExclusion,
  type McpUsageExecutor,
} from './mcpUsageStore';

let database: PGlite;
const dialect = new PgDialect();
const execute: McpUsageExecutor = async (statement) => {
  const query = dialect.sqlToQuery(statement);
  return database.query(query.sql, query.params);
};
const hashes = { a: 'a'.repeat(64), b: 'b'.repeat(64), c: 'c'.repeat(64), d: 'd'.repeat(64) };
let now: Date;
const startEnv = process.env.MCP_USAGE_TRACKING_STARTED_AT;

function event(patch: Partial<McpUsageEvent> = {}): McpUsageEvent {
  return {
    id: randomUUID(), occurredAt: new Date(now.getTime() - 60_000).toISOString(),
    toolName: 'analyze_labor', category: 'analysis', outcome: 'success', completedAnalysis: true,
    subjectHash: hashes.a, sessionHash: null, sourceEvidence: 'openai_metadata', hashVersion: 'v1',
    exclusionReason: null, environment: 'production', durationMs: 12, ...patch,
  };
}

describe('MCP usage durable counts', () => {
  beforeAll(async () => {
    database = new PGlite();
    await database.exec(readFileSync('drizzle/0006_mcp_usage.sql', 'utf8'));
  }, 60_000);
  afterAll(async () => { await database.close(); });
  beforeEach(async () => {
    now = new Date();
    delete process.env.MCP_USAGE_TRACKING_STARTED_AT;
    await database.exec('truncate mcp_usage_events, mcp_usage_exclusions, mcp_usage_exclusion_audit');
  });
  afterEach(() => {
    if (startEnv === undefined) delete process.env.MCP_USAGE_TRACKING_STARTED_AT;
    else process.env.MCP_USAGE_TRACKING_STARTED_AT = startEnv;
  });

  it('counts completed analyses and observed IDs separately from anonymous, setup, errors, and preview traffic', async () => {
    for (const row of [
      event(), event(),
      event({ subjectHash: hashes.b, toolName: 'get_operator_system', category: 'knowledge', completedAnalysis: false }),
      event({ subjectHash: null, sourceEvidence: 'unknown' }),
      event({ subjectHash: hashes.c, exclusionReason: 'owner_session' }),
      event({ subjectHash: hashes.d, outcome: 'tool_error', completedAnalysis: false }),
      event({ subjectHash: hashes.d, outcome: 'needs_input', completedAnalysis: false }),
      event({ environment: 'preview' }),
    ]) await recordMcpUsageEvent(row, execute);
    const report = await getMcpUsageReport({ now }, execute);
    expect(report.totals).toEqual({
      recordedCalls: 7, successfulCalls: 5, completedAnalyses: 4,
      includedCompletedAnalyses: 3, distinctObservedSubjects: 1,
      unknownIdentityCompletedAnalyses: 1, excludedCalls: 1, excludedCompletedAnalyses: 1,
      needsInput: 1, errors: 1, nonProductionCalls: 1,
    });
    expect(report.observedPeople).toBeNull();
    expect(report.externalOperators).toBeNull();
    expect(report.recentEvents).toHaveLength(8);
    expect(report.recentEvents.some((row) => row.toolName === 'get_operator_system')).toBe(true);
    expect(report.tools.find((tool) => tool.toolName === 'get_operator_system')?.completedAnalyses).toBe(0);
  });

  it('uses an inclusive start and exclusive end, and does not claim pretracking history', async () => {
    const since = new Date(now.getTime() - 2 * 86_400_000).toISOString();
    await recordMcpUsageEvent(event({ occurredAt: since }), execute);
    await recordMcpUsageEvent(event({ occurredAt: now.toISOString(), subjectHash: hashes.b }), execute);
    const report = await getMcpUsageReport({ now, since, until: now.toISOString() }, execute);
    expect(report.totals.completedAnalyses).toBe(1);
    expect(report.trackingStartBasis).toBe('first_recorded_event');
    expect(report.trackingStartedAt).toBe(since);
    process.env.MCP_USAGE_TRACKING_STARTED_AT = new Date(now.getTime() - 3 * 86_400_000).toISOString();
    expect((await getMcpUsageReport({ now }, execute)).trackingStartBasis).toBe('configured');
    expect(() => mcpUsageRange({ now, since: 'invalid' })).toThrow(McpUsageInputError);
    expect(() => mcpUsageRange({ now, since: new Date(now.getTime() - 91 * 86_400_000).toISOString() })).toThrow(McpUsageInputError);
  });

  it('applies owner-managed exclusions retrospectively and audits each change without erasing event-level exclusions', async () => {
    await recordMcpUsageEvent(event(), execute);
    await recordMcpUsageEvent(event({ subjectHash: hashes.c, exclusionReason: 'owner_session' }), execute);
    await setMcpUsageExclusion(hashes.a, 'team', execute);
    let report = await getMcpUsageReport({ now }, execute);
    expect(report.totals.distinctObservedSubjects).toBe(0);
    expect(report.totals.excludedCompletedAnalyses).toBe(2);
    expect(report.recentExclusionChanges[0]).toMatchObject({ action: 'exclude', reason: 'team' });
    await setMcpUsageExclusion(hashes.a, null, execute);
    await setMcpUsageExclusion(hashes.c, null, execute);
    report = await getMcpUsageReport({ now }, execute);
    expect(report.totals.distinctObservedSubjects).toBe(1);
    expect(report.totals.excludedCompletedAnalyses).toBe(1);
    expect(report.recentExclusionChanges).toHaveLength(3);
    await expect(setMcpUsageExclusion(hashes.d, 'test', execute)).rejects.toThrow('has not been observed');
    expect((await getMcpUsageReport({ now }, execute)).recentExclusionChanges).toHaveLength(3);
  });

  it('persists only the metadata whitelist, deduplicates the same event ID, and enforces completion consistency', async () => {
    const row = { ...event(), csv: 'PRIVATE EMPLOYEE DATA', authorization: 'SECRET TOKEN' };
    await recordMcpUsageEvent(row, execute);
    await recordMcpUsageEvent(row, execute);
    const saved = await execute(sql`select * from mcp_usage_events`);
    expect(saved.rows).toHaveLength(1);
    expect(JSON.stringify(saved.rows)).not.toMatch(/PRIVATE EMPLOYEE DATA|SECRET TOKEN|authorization|csv/);
    await expect(recordMcpUsageEvent(event({ outcome: 'tool_error', completedAnalysis: true }), execute)).rejects.toThrow();
  });

  it('keeps public recording append-only and removes expired detail only on deliberate owner cleanup', async () => {
    await recordMcpUsageEvent(event({ occurredAt: new Date(now.getTime() - 91 * 86_400_000).toISOString() }), execute);
    await recordMcpUsageEvent(event(), execute);
    expect((await execute(sql`select count(*)::int as count from mcp_usage_events`)).rows[0].count).toBe(2);
    expect((await getMcpUsageReport({ now }, execute)).totals.recordedCalls).toBe(1);
    expect(await pruneMcpUsageEvents(now, execute)).toBe(1);
    expect((await execute(sql`select count(*)::int as count from mcp_usage_events`)).rows[0].count).toBe(1);
    expect((await getMcpUsageReport({ now }, execute)).totals.recordedCalls).toBe(1);
  });

  it('deletes only the requested pseudonym and its classifications/audit', async () => {
    await recordMcpUsageEvent(event(), execute);
    await recordMcpUsageEvent(event({ subjectHash: hashes.b }), execute);
    await setMcpUsageExclusion(hashes.a, 'test', execute);
    expect(await deleteMcpUsageForSubject(hashes.a, execute)).toBe(1);
    const report = await getMcpUsageReport({ now }, execute);
    expect(report.subjects.map((subject) => subject.subjectHash)).toEqual([hashes.b]);
    expect(report.recentExclusionChanges).toHaveLength(0);
    expect((await execute(sql`select count(*)::int as count from mcp_usage_exclusions`)).rows[0].count).toBe(0);
  });

  it('returns unavailable rather than invented zeros when persistence cannot be read', async () => {
    const unavailable: McpUsageExecutor = async () => { throw new Error('postgresql://PRIVATE'); };
    await expect(getMcpUsageReport({ now }, unavailable)).rejects.toThrow(McpUsageUnavailableError);
    await expect(getMcpUsageReport({ now }, unavailable)).rejects.not.toThrow('postgresql://PRIVATE');
  });
});
