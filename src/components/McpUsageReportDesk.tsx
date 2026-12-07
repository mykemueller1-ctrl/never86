'use client';

import { useState } from 'react';
import type { McpUsageReport, McpUsageSubjectRow } from '@/lib/mcpUsageStore';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short',
});
function when(value: string | null) { return value ? dateFormat.format(new Date(value)) : 'Not observed'; }
const number = new Intl.NumberFormat('en-US');

export default function McpUsageReportDesk({ initialReport }: { initialReport: McpUsageReport | null }) {
  const [report, setReport] = useState(initialReport);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialReport ? '' : 'Usage records are unavailable. No count can be verified.');
  const [notice, setNotice] = useState('');

  async function refresh(nextDays = days) {
    setBusy(true); setError('');
    try {
      const until = new Date();
      const since = new Date(until.getTime() - nextDays * 86_400_000);
      const response = await fetch(`/api/admin/mcp-usage?since=${encodeURIComponent(since.toISOString())}&until=${encodeURIComponent(until.toISOString())}`, { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok || !body.available) throw new Error(body.error || 'Usage records are unavailable.');
      setReport(body);
    } catch (caught) {
      setReport(null);
      setError(caught instanceof Error ? caught.message : 'Usage records are unavailable.');
    } finally { setBusy(false); }
  }

  async function change(payload: Record<string, unknown>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/mcp-usage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'The change could not be saved.');
      setNotice(success);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The change could not be saved.');
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-[#0b1311] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <nav className="flex gap-5 text-sm text-white/60"><a href="/operator">Owner seat</a><a href="/admin/never86">Admin</a></nav>
        <p className="mt-8 text-xs uppercase tracking-widest text-amber-200">Private owner report</p>
        <h1 className="mt-2 text-3xl font-semibold">Action Shift connection usage</h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-white/70">Public MCP calls may come from ChatGPT or other clients. Observed IDs are pseudonyms; the number of real people or external restaurant operators remains unknown.</p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="text-sm" htmlFor="usage-range">Window</label>
          <select id="usage-range" value={days} disabled={busy} onChange={(event) => { const next = Number(event.target.value); setDays(next); void refresh(next); }} className="rounded border border-white/20 bg-[#17221e] px-3 py-2">
            <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
          </select>
          <button disabled={busy} onClick={() => void refresh()} className="rounded bg-amber-200 px-4 py-2 text-sm font-medium text-black disabled:opacity-50">{busy ? 'Updating…' : 'Refresh'}</button>
        </div>
        {error && <p role="alert" className="mt-5 rounded border border-red-400/40 bg-red-900/20 p-4 text-red-100">{error}</p>}
        {notice && <p role="status" className="mt-5 text-sm text-emerald-200">{notice}</p>}

        {report && <>
          {!report.trackingEnabled && <p role="status" className="mt-5 rounded border border-amber-200/40 bg-amber-900/20 p-4 text-amber-100">New usage recording is turned off. The counts below show only previously stored events; they cannot establish current adoption.</p>}
          {report.trackingEnabled && !report.identityHashingConfigured && <p role="status" className="mt-5 rounded border border-amber-200/40 bg-amber-900/20 p-4 text-amber-100">Identity counting is not configured. New calls can be recorded, but distinct users cannot be counted.</p>}
          <div className="mt-5 text-sm leading-relaxed text-white/55">
            <p>{when(report.since)} through {when(report.until)}. Times shown in Central time; the ending instant is excluded.</p>
            <p>Tracking start: {when(report.trackingStartedAt)} {report.trackingStartBasis === 'first_recorded_event' ? '(first stored event; activation time is not configured)' : report.trackingStartBasis === 'configured' ? '(configured)' : '(no stored event yet)'}. Earlier use is unknown.</p>
            <p>Latest stored production call: {when(report.lastRecordedAt)}. Report refreshed: {when(report.generatedAt)}.</p>
          </div>

          <section aria-label="Usage counts" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card title="Observed IDs with completed analyses" value={report.totals.distinctObservedSubjects} note="Distinct pseudonyms after known exclusions. Not a people count." />
            <Card title="Included completed analyses" value={report.totals.includedCompletedAnalyses} note="Successful analysis calls after known exclusions." />
            <Card title="Completed analyses without an ID" value={report.totals.unknownIdentityCompletedAnalyses} note="Calls that cannot be deduplicated into people." />
            <Card title="Known excluded analyses" value={report.totals.excludedCompletedAnalyses} note="Owner, team, CTAP or authenticated test exclusions." />
          </section>
          <p className="mt-5 text-sm text-white/70">{number.format(report.totals.successfulCalls)} successful production calls total · {number.format(report.totals.needsInput)} needing more input · {number.format(report.totals.errors)} tool or protocol errors · {number.format(report.totals.excludedCalls)} known excluded calls · {number.format(report.totals.nonProductionCalls)} preview/development calls kept outside production totals.</p>

          <section className="mt-10">
            <h2 className="text-xl font-semibold">Tools used</h2>
            <p className="mt-2 text-sm text-white/60">Knowledge and setup calls stay visible. They do not count as completed restaurant analyses. Call and error totals include known internal traffic.</p>
            <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
              <thead className="border-b border-white/20 text-white/55"><tr><th className="py-3 pr-4">Tool</th><th className="pr-4">Category</th><th className="pr-4">Calls</th><th className="pr-4">Included analyses</th><th className="pr-4">Excluded analyses</th><th>Errors</th></tr></thead>
              <tbody>{report.tools.map((tool) => <tr key={`${tool.toolName}:${tool.category}`} className="border-b border-white/10"><td className="py-3 pr-4 font-mono text-xs">{tool.toolName}</td><td className="pr-4">{tool.category}</td><td className="pr-4">{tool.calls}</td><td className="pr-4">{tool.includedCompletedAnalyses}</td><td className="pr-4">{tool.excludedCompletedAnalyses}</td><td>{tool.errors}</td></tr>)}</tbody>
            </table>{report.tools.length === 0 && <p className="py-4 text-white/60">No stored calls in this window. This does not establish zero historical users.</p>}</div>
          </section>

          <section className="mt-10">
            <h2 className="text-xl font-semibold">Review observed IDs</h2>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-white/60">Classify an ID only when you have evidence it belongs to your own use, the team, CTAP or a test. Each change is recorded. Including an ID cannot remove an authenticated exclusion already attached to an individual call.</p>
            {report.subjectRowsLimited && <p className="mt-2 text-sm text-amber-200">Showing the 50 most recently observed IDs. Totals include all matching records.</p>}
            <div className="mt-4 space-y-3">{report.subjects.map((subject) => <Subject key={`${subject.hashVersion}:${subject.subjectHash}`} subject={subject} disabled={busy} onSave={(reason) => void change({ action: 'set_exclusion', subjectHash: subject.subjectHash, reason }, 'Classification saved and counts refreshed.')} />)}</div>
            {!report.subjects.length && <p className="mt-4 text-sm text-white/60">No subject IDs were recorded in this window.</p>}
          </section>

          <details className="mt-10 rounded border border-white/15 p-4">
            <summary className="cursor-pointer font-medium">Recent calls and classification changes</summary>
            <p className="mt-3 text-xs text-white/55">Latest 20 stored calls in the selected window, including knowledge calls. This is a bounded view, not the source of the totals.</p>
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="text-white/55"><th className="py-2 pr-4">Time</th><th className="pr-4">Tool / outcome</th><th className="pr-4">Subject</th><th>Scope / exclusion</th></tr></thead><tbody>{report.recentEvents.map((event) => <tr key={event.id} className="border-t border-white/10"><td className="py-2 pr-4">{when(event.occurredAt)}</td><td className="pr-4">{event.toolName}<br />{event.outcome}</td><td className="pr-4 font-mono">{event.subjectHash?.slice(0, 12) ?? 'Unknown'}</td><td>{event.environment}<br />{event.exclusionReason ?? 'Unclassified'}</td></tr>)}</tbody></table></div>
            <h3 className="mt-6 text-sm font-medium">Classification audit — latest 20 changes</h3>
            <ul className="mt-2 space-y-2 text-xs text-white/60">{report.recentExclusionChanges.map((item, index) => <li key={`${item.subjectHash}:${item.createdAt}:${index}`}>{when(item.createdAt)} · {item.label} · {item.action === 'include' ? 'Manual exclusion removed' : `Excluded as ${item.reason}`}</li>)}</ul>
          </details>

          <section className="mt-8 border-t border-white/15 pt-6">
            <h2 className="text-lg font-semibold">What these numbers can establish</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-white/60">{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
            <button disabled={busy} onClick={() => { if (window.confirm('Remove stored call records older than 90 days? Recent records and classifications stay available.')) void change({ action: 'prune' }, 'Records older than 90 days were cleaned up.'); }} className="mt-5 rounded border border-white/25 px-4 py-2 text-sm text-white/70 disabled:opacity-50">Clean records older than 90 days</button>
          </section>
        </>}
      </div>
    </main>
  );
}

function Card({ title, value, note }: { title: string; value: number; note: string }) {
  return <div className="rounded-xl border border-white/15 bg-white/[0.03] p-5"><h2 className="text-sm text-white/65">{title}</h2><p className="mt-3 text-4xl font-semibold">{number.format(value)}</p><p className="mt-3 text-xs leading-relaxed text-white/50">{note}</p></div>;
}

function Subject({ subject, disabled, onSave }: { subject: McpUsageSubjectRow; disabled: boolean; onSave: (reason: string | null) => void }) {
  const [reason, setReason] = useState(subject.exclusionReason ?? '');
  return <details className="rounded border border-white/15 p-4"><summary className="cursor-pointer text-sm"><span className="font-mono">{subject.label}</span><span className="ml-4 text-white/65">{subject.includedCompletedAnalyses} included analyses · last {when(subject.lastSeenAt)}</span></summary>
    <p className="mt-3 text-xs text-white/60">Recorded call exclusions: {subject.recordedExclusions.join(', ') || 'None'}. Current manual classification: {subject.exclusionReason || 'Included / not classified'}.</p>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label className="text-sm" htmlFor={`class-${subject.subjectHash}`}>Classification</label>
      <select id={`class-${subject.subjectHash}`} value={reason} disabled={disabled} onChange={(event) => setReason(event.target.value)} className="rounded border border-white/20 bg-[#17221e] px-3 py-2 text-sm">
        <option value="">Include / not classified</option>
        <option value="owner">Owner use</option>
        <option value="team">Team use</option>
        <option value="ctap">CTAP use</option>
        <option value="test">Test</option>
      </select>
      <button disabled={disabled} onClick={() => onSave(reason || null)} className="rounded border border-amber-200/50 px-3 py-2 text-sm text-amber-100 disabled:opacity-50">Save classification</button>
    </div>
    <ul className="mt-4 space-y-2 text-xs text-white/60">{subject.events.map((event, index) => <li key={`${event.occurredAt}:${index}`}>{when(event.occurredAt)} · {event.toolName} · {event.outcome}{event.exclusionReason ? ` · ${event.exclusionReason}` : ''}</li>)}</ul>
  </details>;
}
