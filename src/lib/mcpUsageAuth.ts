import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { adminOk, adminBearerOk } from './adminBearerAuth';

/** A separate read/manage credential scoped to this usage report only. */
export function mcpUsageReportSecretOk(req: NextRequest): boolean {
  const secret = process.env.MCP_USAGE_REPORT_SECRET?.trim();
  const header = req.headers.get('authorization');
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(header.slice(7)), hash(secret));
}

export async function mcpUsageReportAuthorized(req: NextRequest): Promise<boolean> {
  return mcpUsageReportSecretOk(req) || await adminOk(req);
}

/** HTML is available only through the existing owner/admin login cookies. */
export async function mcpUsageOwnerPageAuthorized(req: NextRequest): Promise<boolean> {
  return adminOk(new NextRequest(req.url, {
    headers: { cookie: req.headers.get('cookie') ?? '' },
  }));
}

/** Cookie-authenticated changes must originate from this origin. */
export function mcpUsageMutationOriginOk(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (origin) return origin === req.nextUrl.origin;
  if (mcpUsageReportSecretOk(req)) return true;
  // Remove cookies when checking for a server-to-server administrative bearer.
  const bearerOnly = new NextRequest(req.url, {
    headers: { authorization: req.headers.get('authorization') ?? '' },
  });
  return adminBearerOk(bearerOnly);
}
