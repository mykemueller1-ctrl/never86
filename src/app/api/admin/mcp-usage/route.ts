import { NextRequest, NextResponse } from 'next/server';
import { mcpUsageMutationOriginOk, mcpUsageReportAuthorized } from '@/lib/mcpUsageAuth';
import {
  getMcpUsageReport, McpUsageInputError, McpUsageUnavailableError,
  MCP_USAGE_EXCLUSION_REASONS, pruneMcpUsageEvents, setMcpUsageExclusion,
  type McpUsageExclusionReason,
} from '@/lib/mcpUsageStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie, Authorization' };

function failure(error: unknown) {
  if (error instanceof McpUsageInputError) {
    return NextResponse.json({ error: error.message }, { status: 400, headers });
  }
  return NextResponse.json({
    available: false, counts: null,
    error: new McpUsageUnavailableError().message,
  }, { status: 503, headers });
}

export async function GET(req: NextRequest) {
  if (!(await mcpUsageReportAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });
  }
  try {
    const since = req.nextUrl.searchParams.get('since') ?? undefined;
    const until = req.nextUrl.searchParams.get('until') ?? undefined;
    return NextResponse.json(await getMcpUsageReport({ since, until }), { headers });
  } catch (error) { return failure(error); }
}

/** All classification changes require owner/admin authorization and are audited. */
export async function POST(req: NextRequest) {
  if (!(await mcpUsageReportAuthorized(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });
  }
  if (!mcpUsageMutationOriginOk(req)) {
    return NextResponse.json({ error: 'A same-origin request or authenticated API bearer is required.' }, { status: 403, headers });
  }
  if (!req.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Use application/json.' }, { status: 415, headers });
  }
  try {
    const raw = await req.text();
    if (raw.length > 2048) throw new McpUsageInputError('Request too large.');
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { throw new McpUsageInputError('Invalid JSON.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new McpUsageInputError('Invalid request.');
    if (body.action === 'prune') {
      return NextResponse.json({ ok: true, removedEvents: await pruneMcpUsageEvents() }, { headers });
    }
    if (body.action !== 'set_exclusion' || typeof body.subjectHash !== 'string' ||
        !(body.reason === null || MCP_USAGE_EXCLUSION_REASONS.includes(body.reason as McpUsageExclusionReason))) {
      throw new McpUsageInputError('Choose set_exclusion with an observed subject and owner, team, ctap, test, or null.');
    }
    await setMcpUsageExclusion(body.subjectHash, body.reason as McpUsageExclusionReason | null);
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) { return failure(error); }
}
