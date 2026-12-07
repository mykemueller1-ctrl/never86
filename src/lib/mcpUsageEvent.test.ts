import { describe, expect, it } from 'vitest';
import { buildActionShift } from './actionShift';
import { runLaborDrift } from './laborDriftCsv';
import {
  buildMcpUsageEvent,
  hashMcpUsageIdentity,
  type McpUsageEventContext,
} from './mcpUsageEvent';

const SECRET = 'test-only-usage-hmac-secret-at-least-32-bytes';
const CONTEXT: McpUsageEventContext = {
  id: 'server-event-1',
  now: () => new Date('2026-12-07T04:00:00.000Z'),
  hmacSecret: SECRET,
  hashVersion: 'v1',
  environment: 'production',
  durationMs: 12.4,
};

function call(
  name = 'analyze_labor',
  args: Record<string, unknown> = {},
  meta: unknown = { 'openai/subject': 'subject-example', 'openai/session': 'conversation-example' },
) {
  return { jsonrpc: '2.0', id: 'client-request-1', method: 'tools/call', params: { name, arguments: args, _meta: meta } };
}

function response(payload: unknown, isError = false) {
  return {
    jsonrpc: '2.0',
    id: 'client-request-1',
    result: { content: [{ type: 'text', text: JSON.stringify(payload) }], ...(isError ? { isError: true } : {}) },
  };
}

const SUCCESS = response({ evidenceState: 'Unverified', report: { rowsParsed: 1, totalDriftMinutes: 30 } });

describe('MCP usage event privacy and identity', () => {
  it('deduplicates subjects independently of calls and sessions without persisting raw data', () => {
    const first = buildMcpUsageEvent(call('analyze_labor', { csv: 'sensitive payroll input' }), SUCCESS, CONTEXT)!;
    const second = buildMcpUsageEvent(
      call('analyze_labor', {}, { 'openai/subject': 'subject-example', 'openai/session': 'another-conversation' }),
      SUCCESS,
      { ...CONTEXT, id: 'server-event-2' },
    )!;
    expect(first.subjectHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.subjectHash).toBe(second.subjectHash);
    expect(first.sessionHash).not.toBe(second.sessionHash);
    expect(first.sourceEvidence).toBe('openai_metadata');
    expect(first).toMatchObject({ id: 'server-event-1', occurredAt: '2026-12-07T04:00:00.000Z', durationMs: 12 });
    const saved = JSON.stringify(first);
    for (const value of ['subject-example', 'conversation-example', 'sensitive payroll input', 'client-request-1', 'rowsParsed']) {
      expect(saved).not.toContain(value);
    }
  });

  it('uses domain-separated, versioned keyed hashes', () => {
    const subject = hashMcpUsageIdentity('same-id', 'subject', SECRET);
    expect(subject).not.toBe(hashMcpUsageIdentity('same-id', 'session', SECRET));
    expect(subject).not.toBe(hashMcpUsageIdentity('same-id', 'subject', `${SECRET}-rotated`));
    expect(subject).not.toBe(hashMcpUsageIdentity('same-id', 'subject', SECRET, 'v2'));
  });

  it('keeps absent, malformed, oversized and argument-supplied identity unknown', () => {
    for (const meta of [null, [], {}, { 'openai/subject': ' ' }, { 'openai/subject': {} },
      { 'openai/subject': 'x'.repeat(1025) }, { 'openai/subject': 'bad\nvalue' },
      { 'openai/userAgent': 'ChatGPT', 'openai/organization': 'org-example' }]) {
      const event = buildMcpUsageEvent(call('analyze_labor', {
        _meta: { 'openai/subject': 'spoofed-in-arguments' },
        user_id: 'invented-person',
      }, meta), SUCCESS, CONTEXT)!;
      expect(event).toMatchObject({ subjectHash: null, sessionHash: null, sourceEvidence: 'unknown' });
    }
  });

  it('does not substitute a conversation ID for a missing user ID', () => {
    const event = buildMcpUsageEvent(call('analyze_labor', {}, { 'openai/session': 'conversation-example' }), SUCCESS, CONTEXT)!;
    expect(event.subjectHash).toBeNull();
    expect(event.sessionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(event.sourceEvidence).toBe('openai_metadata');
  });

  it('never falls back to raw identifiers when the dedicated secret is missing or too short', () => {
    for (const secret of [undefined, null, '', ' ', 'short-key']) {
      const event = buildMcpUsageEvent(call(), SUCCESS, { ...CONTEXT, hmacSecret: secret })!;
      expect(event).toMatchObject({ subjectHash: null, sessionHash: null, hashVersion: 'unavailable' });
      expect(JSON.stringify(event)).not.toContain('subject-example');
    }
  });

  it('skips all event creation for request opt-outs and global privacy control', () => {
    expect(buildMcpUsageEvent(call('analyze_labor', { usage_tracking: false }), SUCCESS, CONTEXT)).toBeNull();
    expect(buildMcpUsageEvent(call('analyze_labor', {}, { 'never86/usageOptOut': true }), SUCCESS, CONTEXT)).toBeNull();
    expect(buildMcpUsageEvent(call(), SUCCESS, { ...CONTEXT, globalPrivacyControl: true })).toBeNull();
    expect(buildMcpUsageEvent(call('analyze_labor', { usage_tracking: true }), SUCCESS, CONTEXT)).not.toBeNull();
  });

  it('accepts exclusions only from server-verified context, never tool arguments or metadata', () => {
    const request = call('analyze_labor', { internal: true, owner: true }, {
      'never86/internal': true,
      exclusionReason: 'owner_session',
      'openai/subject': 'subject-example',
    });
    expect(buildMcpUsageEvent(request, SUCCESS, CONTEXT)?.exclusionReason).toBeNull();
    for (const reason of ['owner_session', 'authenticated_test'] as const) {
      expect(buildMcpUsageEvent(request, SUCCESS, { ...CONTEXT, exclusionReason: reason })?.exclusionReason).toBe(reason);
    }
  });
});

describe('MCP usage completion semantics', () => {
  it('ignores protocol discovery, batches, privacy calls and unknown tool names', () => {
    for (const request of [null, [], [call()], { method: 'initialize' },
      { method: 'tools/list' }, { method: 'resources/read' },
      call('manage_usage_privacy'), call('unknown_tool'), call('__proto__'), call('constructor')]) {
      expect(buildMcpUsageEvent(request, SUCCESS, CONTEXT)).toBeNull();
    }
  });

  it('separates rulebooks, knowledge modes and setup from completed analyses', () => {
    for (const [name, args, category] of [
      ['get_operator_system', {}, 'knowledge'],
      ['convert_uom', { op: 'knowledge' }, 'knowledge'],
      ['analyze_recipe_cost', { mode: 'knowledge' }, 'knowledge'],
      ['ask_pour_standards', {}, 'setup'],
      ['declare_pour_standards', {}, 'setup'],
      ['ask_fountain_standards', {}, 'setup'],
      ['convert_uom', { op: 'cup_service' }, 'setup'],
    ] as const) {
      expect(buildMcpUsageEvent(call(name, args), response({ ok: true }), CONTEXT))
        .toMatchObject({ category, outcome: 'success', completedAnalysis: false });
    }
  });

  it('counts a real labor analysis even when missing pay data leaves dollars unknown', () => {
    const csv = 'Location,Employee,Scheduled Start,Scheduled End,Clock In,Clock Out\nExample,Example Cook,2026-12-01 10:00,2026-12-01 18:00,2026-12-01 10:00,2026-12-01 18:30';
    const report = runLaborDrift(csv, 'straight-time');
    expect(report).toMatchObject({ rowsParsed: 1, totalDriftDollars: null });
    expect(buildMcpUsageEvent(call('analyze_labor', { csv }), response({ evidenceState: 'Unverified', report }), CONTEXT))
      .toMatchObject({ category: 'analysis', outcome: 'success', completedAnalysis: true });
  });

  it('does not confuse a useful close result’s source-proof checklist with a missing-input response', () => {
    const built = buildActionShift({ grossSales: 1000, expectedCash: 300, enteredDeposit: 290 });
    expect(built.ok).toBe(true);
    if (!built.ok) throw new Error('Test fixture did not create a close result');
    expect(built.result.missingEvidence.length).toBeGreaterThan(0);
    expect(buildMcpUsageEvent(call('build_action_shift', { gross_sales: 1000 }), response(built.result), CONTEXT))
      .toMatchObject({ outcome: 'success', completedAnalysis: true });
  });

  it('does not count Missing Evidence or an ask phase as completed analysis', () => {
    for (const payload of [
      { phase: 'ask', evidenceState: 'Missing Evidence', questions: ['Provide the unit pour.'] },
      { evidenceState: 'Missing Evidence' },
      { report: { phase: 'ask' } },
      { status: 'needs_input' },
    ]) {
      expect(buildMcpUsageEvent(call('analyze_recipe_cost', { mode: 'fountain_spirit_drink' }), response(payload), CONTEXT))
        .toMatchObject({ outcome: 'needs_input', completedAnalysis: false });
    }
    expect(buildMcpUsageEvent(call('analyze_recipe_cost', { mode: 'fountain_spirit_drink' }),
      response({ phase: 'costed', evidenceState: 'Unverified' }), CONTEXT))
      .toMatchObject({ outcome: 'success', completedAnalysis: true });
  });

  it('distinguishes protocol errors from tool errors, including HTTP-200 error envelopes', () => {
    expect(buildMcpUsageEvent(call(), { jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'Invalid params' } }, CONTEXT))
      .toMatchObject({ outcome: 'protocol_error', completedAnalysis: false });
    expect(buildMcpUsageEvent(call(), response({ error: 'Invalid CSV' }, true), CONTEXT))
      .toMatchObject({ outcome: 'tool_error', completedAnalysis: false });
    expect(buildMcpUsageEvent(call(), response({ ok: false, evidenceState: 'Missing Evidence' }), CONTEXT))
      .toMatchObject({ outcome: 'tool_error', completedAnalysis: false });
    expect(buildMcpUsageEvent(call(), response({ report: { ok: false, error: 'Invalid CSV' } }), CONTEXT))
      .toMatchObject({ outcome: 'tool_error', completedAnalysis: false });
  });

  it('fails conservatively for missing or malformed results', () => {
    for (const malformed of [null, [], {}, { jsonrpc: '2.0', result: null },
      { jsonrpc: '2.0', result: {} }, { jsonrpc: '2.0', result: [] }]) {
      expect(buildMcpUsageEvent(call(), malformed, CONTEXT))
        .toMatchObject({ outcome: 'protocol_error', completedAnalysis: false });
    }
    expect(buildMcpUsageEvent(call(), { jsonrpc: '2.0', result: { content: [{ type: 'text', text: 'A plain response' }] } }, CONTEXT))
      .toMatchObject({ outcome: 'success', completedAnalysis: false });
  });

  it('accepts structuredContent while keeping free-text warnings and nested input rows out of classification', () => {
    const result = { jsonrpc: '2.0', result: { structuredContent: {
      evidenceState: 'Unverified',
      warning: 'Missing Evidence is never a zero-cost claim.',
      report: { rowsParsed: 1, rows: [{ status: 'missing', ok: false }] },
    } } };
    expect(buildMcpUsageEvent(call(), result, CONTEXT)).toMatchObject({ outcome: 'success', completedAnalysis: true });
  });

  it('uses injected clocks, rejects invalid timestamps and normalizes finite duration', () => {
    expect(buildMcpUsageEvent(call(), SUCCESS, { ...CONTEXT, occurredAt: '2026-12-06T22:00:00-06:00', durationMs: -4 }))
      .toMatchObject({ occurredAt: '2026-12-07T04:00:00.000Z', durationMs: 0 });
    expect(buildMcpUsageEvent(call(), SUCCESS, { ...CONTEXT, durationMs: Number.NaN })?.durationMs).toBe(0);
    expect(buildMcpUsageEvent(call(), SUCCESS, { ...CONTEXT, occurredAt: 'not-a-date' })).toBeNull();
  });
});
