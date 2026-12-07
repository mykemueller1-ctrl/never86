import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';
import { signOperatorSession, OPERATOR_COOKIE } from '@/lib/operatorSession';
import { getMcpUsageReport, setMcpUsageExclusion, pruneMcpUsageEvents, McpUsageUnavailableError, type McpUsageReport } from '@/lib/mcpUsageStore';
import { mcpUsageOwnerPageAuthorized } from '@/lib/mcpUsageAuth';
import { proxy } from '@/proxy';

vi.mock('@/lib/mcpUsageStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/mcpUsageStore')>();
  return { ...actual, getMcpUsageReport: vi.fn(), setMcpUsageExclusion: vi.fn(), pruneMcpUsageEvents: vi.fn() };
});
const reportSecret = 'usage-report-test-secret-01234567890123456789';
const url = 'https://www.never86.ai/api/admin/mcp-usage';
function request(headers: Record<string, string> = {}, body?: unknown) {
  return new NextRequest(url, {
    method: body ? 'POST' : 'GET', headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
async function ownerCookie(email = 'mykemueller1@gmail.com') {
  return `${OPERATOR_COOKIE}=${await signOperatorSession(1, email, Date.now())}`;
}

describe('private MCP usage report authorization', () => {
  beforeEach(() => {
    vi.stubEnv('MCP_USAGE_REPORT_SECRET', reportSecret);
    vi.stubEnv('OPERATOR_SESSION_SECRET', 'signed-cookie-test-secret');
    vi.stubEnv('ADMIN_PASSWORD', ''); vi.stubEnv('ADMIN_API_SECRET', ''); vi.stubEnv('CRON_SECRET', ''); vi.stubEnv('OWNER_EMAIL', '');
    vi.mocked(getMcpUsageReport).mockResolvedValue({ available: true, observedPeople: null } as McpUsageReport);
    vi.mocked(setMcpUsageExclusion).mockResolvedValue();
    vi.mocked(pruneMcpUsageEvents).mockResolvedValue(2);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it('checks authorization before reading the database', async () => {
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request({ authorization: 'Bearer wrong' }))).status).toBe(401);
    expect((await GET(request({ cookie: `${OPERATOR_COOKIE}=forged` }))).status).toBe(401);
    expect(getMcpUsageReport).not.toHaveBeenCalled();
  });

  it('accepts the scoped report bearer, exact owner, or existing admin login and always disables caching', async () => {
    const acceptedHeaders: Record<string, string>[] = [
      { authorization: `Bearer ${reportSecret}` }, { cookie: await ownerCookie() },
    ];
    for (const headers of acceptedHeaders) {
      const response = await GET(request(headers));
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toContain('no-store');
      expect((await response.json()).observedPeople).toBeNull();
    }
    vi.stubEnv('ADMIN_PASSWORD', 'existing-admin-test');
    const token = createHash('sha256').update('existing-admin-test').digest('hex');
    expect((await GET(request({ cookie: `n86_admin_auth=${token}` }))).status).toBe(200);
  });

  it('denies ordinary signed-in operators and owner aliases', async () => {
    for (const email of ['random@example.com', 'mykemueller1+test@gmail.com']) {
      expect((await GET(request({ cookie: await ownerCookie(email) }))).status).toBe(401);
    }
    expect(getMcpUsageReport).not.toHaveBeenCalled();
  });

  it('keeps the HTML route cookie-only and the proxy exception scoped to this report', async () => {
    expect(await mcpUsageOwnerPageAuthorized(request({ authorization: `Bearer ${reportSecret}` }))).toBe(false);
    expect(await mcpUsageOwnerPageAuthorized(request({ cookie: await ownerCookie() }))).toBe(true);
    const reportRequest = new NextRequest('https://www.never86.ai/admin/mcp-usage', { headers: { cookie: await ownerCookie() } });
    const allowed = await proxy(reportRequest);
    expect(allowed.headers.get('x-middleware-next')).toBe('1');
    expect(allowed.headers.get('cache-control')).toContain('no-store');
    const other = await proxy(new NextRequest('https://www.never86.ai/admin/never86', { headers: { cookie: await ownerCookie() } }));
    expect(other.headers.get('location')).toContain('/reports/login');
    const denied = await proxy(new NextRequest('https://www.never86.ai/admin/mcp-usage', { headers: { cookie: await ownerCookie('random@example.com') } }));
    expect(denied.headers.get('location')).toContain('/login');
  });

  it('requires same-origin cookie mutations or the valid scoped API bearer', async () => {
    const body = { action: 'set_exclusion', subjectHash: 'a'.repeat(64), reason: 'owner' };
    expect((await POST(request({ cookie: await ownerCookie(), origin: 'https://attacker.invalid' }, body))).status).toBe(403);
    expect((await POST(request({ cookie: await ownerCookie() }, body))).status).toBe(403);
    expect(setMcpUsageExclusion).not.toHaveBeenCalled();
    expect((await POST(request({ cookie: await ownerCookie(), origin: 'https://www.never86.ai' }, body))).status).toBe(200);
    expect((await POST(request({ authorization: `Bearer ${reportSecret}` }, { ...body, reason: null }))).status).toBe(200);
    expect(setMcpUsageExclusion).toHaveBeenCalledWith('a'.repeat(64), null);
  });

  it('does not let unauthenticated callers classify or delete records', async () => {
    expect((await POST(request({}, { action: 'set_exclusion', subjectHash: 'a'.repeat(64), reason: 'test' }))).status).toBe(401);
    expect((await POST(request({}, { action: 'prune' }))).status).toBe(401);
    expect(setMcpUsageExclusion).not.toHaveBeenCalled(); expect(pruneMcpUsageEvents).not.toHaveBeenCalled();
  });

  it('shows unavailability instead of zero when storage fails', async () => {
    vi.mocked(getMcpUsageReport).mockRejectedValue(new McpUsageUnavailableError());
    const response = await GET(request({ authorization: `Bearer ${reportSecret}` }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ available: false, counts: null });
    expect(response.headers.get('cache-control')).toContain('no-store');
  });
});
