import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextRequest } from 'next/server';
import { mcpUsageOwnerPageAuthorized } from '@/lib/mcpUsageAuth';
import { getMcpUsageReport, type McpUsageReport } from '@/lib/mcpUsageStore';
import McpUsageReportDesk from '@/components/McpUsageReportDesk';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: "Private Action Shift usage | Never 86'd", robots: { index: false, follow: false } };

export default async function McpUsagePage() {
  const request = new NextRequest('https://www.never86.ai/admin/mcp-usage', { headers: await headers() });
  if (!(await mcpUsageOwnerPageAuthorized(request))) redirect('/login?next=%2Fadmin%2Fmcp-usage');
  let report: McpUsageReport | null = null;
  try { report = await getMcpUsageReport(); } catch { /* Explicit unavailable state below. */ }
  return <McpUsageReportDesk initialReport={report} />;
}
