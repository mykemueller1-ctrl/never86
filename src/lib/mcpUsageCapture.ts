import { timingSafeEqual } from 'node:crypto';
import { after, type NextRequest } from 'next/server';
import { ownerPersonSessionOk } from '@/lib/adminBearerAuth';
import { buildMcpUsageEvent, type McpUsageExclusionReason } from '@/lib/mcpUsageEvent';
import { recordMcpUsageEvent } from '@/lib/mcpUsageStore';

/** A dedicated test credential can exclude a test; it grants no report/admin access. */
export function mcpUsageTestAuthenticated(headers: Headers): boolean {
  const expected = process.env.MCP_USAGE_TEST_SECRET;
  const supplied = headers.get('x-never86-usage-test');
  if (!expected || Buffer.byteLength(expected) < 32 || !supplied) return false;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Metrics are optional and never change a public restaurant tool's response. */
export async function captureMcpUsage(
  httpRequest: NextRequest,
  call: unknown,
  response: Response,
  durationMs: number,
): Promise<void> {
  if (process.env.MCP_USAGE_ENABLED !== 'true') return;
  try {
    const environment = process.env.VERCEL_ENV === 'production' ? 'production'
      : process.env.VERCEL_ENV === 'preview' ? 'preview' : 'development';
    let exclusionReason: McpUsageExclusionReason | null = null;
    if (mcpUsageTestAuthenticated(httpRequest.headers)) {
      exclusionReason = 'authenticated_test';
    } else if (httpRequest.cookies.has('n86_operator') && await ownerPersonSessionOk(httpRequest)) {
      exclusionReason = 'owner_session';
    }
    const event = buildMcpUsageEvent(call, await response.clone().json(), {
      environment,
      hmacSecret: process.env.MCP_USAGE_HMAC_SECRET,
      hashVersion: process.env.MCP_USAGE_HASH_VERSION ?? 'v1',
      durationMs,
      exclusionReason,
      globalPrivacyControl: httpRequest.headers.get('sec-gpc') === '1',
    });
    if (!event) return;
    // Next's after() keeps the persistence task alive after the response is sent.
    // Never attach the raw request, result, credentials, or error object to a log.
    after(async () => {
      try {
        await recordMcpUsageEvent(event);
      } catch {
        console.error('mcp_usage_write_failed');
      }
    });
  } catch {
    console.error('mcp_usage_capture_failed');
  }
}
