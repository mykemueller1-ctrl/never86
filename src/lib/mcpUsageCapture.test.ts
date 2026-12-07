import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  tasks: [] as Array<() => Promise<void>>,
  ownerOk: vi.fn(),
  record: vi.fn(),
  after: vi.fn(),
}));

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: mocks.after,
}));
vi.mock('@/lib/adminBearerAuth', () => ({ ownerPersonSessionOk: mocks.ownerOk }));
vi.mock('@/lib/mcpUsageStore', () => ({ recordMcpUsageEvent: mocks.record }));

import { captureMcpUsage, mcpUsageTestAuthenticated } from './mcpUsageCapture';

const secret = 'synthetic-test-secret-at-least-thirty-two-bytes';
const call = {
  jsonrpc: '2.0', id: 1, method: 'tools/call',
  params: { name: 'analyze_labor', arguments: { csv: 'PRIVATE INPUT NEVER LOGGED' },
    _meta: { 'openai/subject': 'synthetic-subject', 'openai/session': 'synthetic-conversation' } },
};
function response() {
  return Response.json({ jsonrpc: '2.0', id: 1,
    result: { content: [{ type: 'text', text: JSON.stringify({ report: { employees: 1, totalDriftMinutes: 30 } }) }] },
  });
}
function request(headers: Record<string, string> = {}) {
  return new NextRequest('https://www.never86.ai/api/mcp', { method: 'POST', headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tasks.length = 0;
  mocks.after.mockImplementation((task: () => Promise<void>) => mocks.tasks.push(task));
  mocks.ownerOk.mockResolvedValue(false);
  mocks.record.mockResolvedValue(undefined);
  vi.stubEnv('MCP_USAGE_ENABLED', 'true');
  vi.stubEnv('MCP_USAGE_HMAC_SECRET', secret);
  vi.stubEnv('MCP_USAGE_TEST_SECRET', secret);
  vi.stubEnv('VERCEL_ENV', 'production');
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('MCP usage capture boundary', () => {
  it('keeps disabled capture entirely out of the request path', async () => {
    vi.stubEnv('MCP_USAGE_ENABLED', 'false');
    await captureMcpUsage(request(), call, response(), 12);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it('schedules metadata after the response and preserves the original body', async () => {
    const result = response();
    await captureMcpUsage(request(), call, result, 12);
    expect(mocks.record).not.toHaveBeenCalled();
    expect(mocks.tasks).toHaveLength(1);
    await mocks.tasks[0]();
    expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({
      toolName: 'analyze_labor', completedAnalysis: true, durationMs: 12,
      sourceEvidence: 'openai_metadata', environment: 'production', exclusionReason: null,
    }));
    const stored = JSON.stringify(mocks.record.mock.calls[0][0]);
    expect(stored).not.toMatch(/synthetic-subject|synthetic-conversation|PRIVATE INPUT|employees/);
    expect(await result.json()).toMatchObject({ jsonrpc: '2.0', id: 1 });
  });

  it('does not schedule an opted-out call, GPC call, or protocol discovery', async () => {
    await captureMcpUsage(request(), { ...call, params: { ...call.params, arguments: { usage_tracking: false } } }, response(), 1);
    await captureMcpUsage(request({ 'sec-gpc': '1' }), call, response(), 1);
    await captureMcpUsage(request(), { jsonrpc: '2.0', id: 2, method: 'tools/list' }, response(), 1);
    expect(mocks.tasks).toHaveLength(0);
  });

  it('excludes an authenticated test, without accepting a self-declared test header', async () => {
    expect(mcpUsageTestAuthenticated(new Headers({ 'x-never86-usage-test': 'true' }))).toBe(false);
    await captureMcpUsage(request({ 'x-never86-usage-test': secret }), call, response(), 1);
    await mocks.tasks[0]();
    expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({ exclusionReason: 'authenticated_test' }));
  });

  it('excludes a verified owner session but not an arbitrary cookie', async () => {
    await captureMcpUsage(request({ cookie: 'n86_operator=forged' }), call, response(), 1);
    await mocks.tasks[0]();
    expect(mocks.record).toHaveBeenLastCalledWith(expect.objectContaining({ exclusionReason: null }));
    mocks.ownerOk.mockResolvedValue(true);
    await captureMcpUsage(request({ cookie: 'n86_operator=verified-by-session-verifier' }), call, response(), 1);
    await mocks.tasks[1]();
    expect(mocks.record).toHaveBeenLastCalledWith(expect.objectContaining({ exclusionReason: 'owner_session' }));
  });

  it('does not break a successful calculation or disclose an error when persistence fails', async () => {
    mocks.record.mockRejectedValue(new Error('database secret and input must never be logged'));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = response();
    await expect(captureMcpUsage(request(), call, result, 1)).resolves.toBeUndefined();
    await expect(mocks.tasks[0]()).resolves.toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith('mcp_usage_write_failed');
    expect(await result.json()).toHaveProperty('result');
  });

  it('fails open for calculations if the scheduling context is unavailable', async () => {
    mocks.after.mockImplementation(() => { throw new Error('no request context'); });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(captureMcpUsage(request(), call, response(), 1)).resolves.toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith('mcp_usage_capture_failed');
  });
});
