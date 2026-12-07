import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "Privacy · Never 86'd",
  description:
    "How Never 86'd handles public MCP inputs, limited usage analytics, retention, opt-outs and deletion requests. No restaurant login on the public pack.",
  alternates: { canonical: 'https://www.never86.ai/privacy' },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="compass min-h-screen">
      <div className="max-w-7xl mx-auto px-6 pt-6 pb-4">
        <Link href="/" className="flex items-start gap-4 group">
          <span className="compass-mark">N</span>
          <span>
            <p className="font-serif text-[24px] leading-none text-ink-800">
              Never 86{"'"}d <span className="italic text-ink-600">· privacy</span>
            </p>
            <p className="compass-eyebrow-dim mt-2">Public MCP · website</p>
          </span>
        </Link>
      </div>

      <article className="max-w-3xl mx-auto px-6 pt-16 pb-24">
        <p className="compass-eyebrow mb-6">— Privacy</p>
        <h1 className="compass-display text-5xl md:text-6xl mb-8">
          Your information. <em>Your choices.</em>
        </h1>
        <p className="compass-body text-lg mb-10">
          Last updated December 6, 2026. Company: Never 86{"'"}d Inc., Fort Dodge, Iowa.
          Contact <a className="font-semibold text-[#0066ff] hover:underline" href="mailto:press@never86.ai">press@never86.ai</a>
          {' '}or{' '}
          <a className="font-semibold text-[#0066ff] hover:underline" href="mailto:myke@never86.ai">myke@never86.ai</a>.
        </p>

        <div className="space-y-8 compass-body text-base">
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Public MCP plugin</h2>
            <p>
              The public connector at https://www.never86.ai/api/mcp works without a Never86 account.
              When your AI client calls a tool, we receive the numbers, CSV or other arguments you choose to supply so we can calculate a result.
              The connector does not read your saved restaurant workspace or change restaurant records.
              ChatGPT and other AI clients process your conversation under their own privacy policies.
              Our separate owner application has its own account and access controls.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Limited usage analytics</h2>
            <p>
              We record a tool name from our fixed public tool list, its category and outcome, whether an analysis completed,
              the event date and duration, the production or test environment, and a server-generated event reference.
              If the client supplies a pseudonymous user or conversation identifier, we store a keyed hash of that identifier
              and a hash-version label. We use these records to understand adoption and reliability, distinguish successful
              analyses from setup or failed calls, and exclude known internal and test activity.
            </p>
            <p className="mt-3">
              The usage recorder does not store raw identifiers, tool arguments, reports, CSVs, calculation results,
              chat text, email addresses, IP addresses or user-agent strings. Client metadata is not proof of a person&apos;s identity.
              Calls without a usable user identifier remain unidentified; they are not turned into an estimated people count.
              Measurement begins when we activate tracking after the updated tool metadata has been accepted.
              The private report shows its start date and does not reconstruct earlier usage.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Skip capture for a call</h2>
            <p>
              Ask your AI client to set <code>usage_tracking</code> to <code>false</code> on each tool call you want excluded.
              The calculation remains available and no usage event is created for that call. This is a per-call choice;
              it does not automatically change later calls. Where a client sends Global Privacy Control, we also skip usage capture.
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">For clients that send MCP metadata</summary>
              <p className="mt-2">
                A call with <code>params._meta[&quot;never86/usageOptOut&quot;] = true</code> also skips capture.
                The ordinary <code>usage_tracking: false</code> argument is available without custom client metadata.
              </p>
            </details>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Access and service providers</h2>
            <p>
              Usage records are available through a private owner report with server-side access checks.
              Vercel hosts the service and Neon stores the usage records as our infrastructure providers.
              We do not sell these usage identifiers or use them for advertising, audience targeting, or tracking people across other services.
              We do not use public-tool arguments to train a public model.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Retention and deletion</h2>
            <p>
              Detailed usage records remain stored until an authenticated owner runs retention cleanup or we complete a verified deletion request.
              Retention cleanup removes events older than 90 days. It does not run on public tool calls or on an automatic schedule.
              The report covers at most 90 days. Known internal or test exclusion labels and their change history are retained
              until removed or deleted with the matching identifier.
            </p>
            <p className="mt-3">
              Contact <a className="font-semibold text-[#0066ff] hover:underline" href="mailto:press@never86.ai">press@never86.ai</a>
              {' '}to request access to or deletion of usage records about you. We verify the request and identify the matching records
              before acting. Because the stored identifiers are pseudonymous, we may need your help to match a request;
              do not send restaurant passwords or private reports for this purpose.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Website</h2>
            <p>
              never86.ai may use website logs and browser analytics to operate the site. Website visits are measured separately
              from public MCP tool calls and do not establish how many people used the ChatGPT plugin.
              Paid or tenant products, if you sign up later, receive a separate notice at signup.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl text-[#1d1d1f] mb-3">Public-tool boundaries</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>No restaurant POS passwords or payment-card collection through this public connector.</li>
              <li>No vendor email, refunds, social posts or movement of money.</li>
              <li>No sale of operator data.</li>
            </ul>
          </section>
        </div>

        <p className="compass-body mt-12 text-sm">
          <Link href="/terms" className="font-semibold text-[#0066ff] hover:underline">Terms</Link>
          {' · '}
          <Link href="/llm-shells" className="font-semibold text-[#0066ff] hover:underline">Try in four LLMs</Link>
        </p>
      </article>
    </main>
  );
}
