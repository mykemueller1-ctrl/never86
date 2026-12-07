import Link from 'next/link';
import type { Metadata } from 'next';
import { MCP_PUBLIC_ENDPOINT } from '@/lib/mcpPublicContract';
import { CopyMcpUrl } from './CopyMcpUrl';

export const metadata: Metadata = {
  title: "Use Never86'd in ChatGPT, Claude, Perplexity, Grok & Gemini",
  description:
    "Connect the public Never86'd MCP for payroll, invoice-price, and restaurant-process analysis, with disclosed usage analytics and per-call opt-out. Private owner data stays in the authenticated owner app.",
  alternates: { canonical: 'https://www.never86.ai/llm-shells' },
  robots: { index: true, follow: true },
};

const STARTERS = [
  'Analyze this labor CSV and show me the three biggest schedule-versus-actual review leads.',
  'Read this invoice CSV SKU by SKU and show me every price increase over 5%.',
  'Build today\'s Action Shift from my prior-day close. No more than three moves.',
];

const PROVIDERS = [
  {
    name: 'Grok',
    status: 'Preferred explain path · remote MCP. Grok explains after the formula.',
    steps: [
      'For saved restaurant records, create your free account at app.never86.app/signup.',
      'Grok can explain a formula card after the formula runs. It does not invent the dollars.',
      'Or open grok.com/connectors → New Connector → Custom and enter the public MCP URL.',
    ],
    href: 'https://docs.x.ai/grok/connectors',
    linkLabel: 'xAI setup guide',
  },
  {
    name: 'ChatGPT',
    status: 'Public ChatGPT app',
    steps: [
      'Open Action Shift in ChatGPT using the link below.',
      'Choose the public tool and share the report or numbers you want checked.',
      'Your private restaurant records remain in the separately authorized owner app.',
    ],
    href: 'https://chatgpt.com/plugins/plugin_asdk_app_6aec26141b508191860961e34bd524d1',
    linkLabel: 'Open Action Shift in ChatGPT',
  },
  {
    name: 'Claude',
    status: 'Remote MCP · custom connector',
    steps: [
      'Go to Customize → Connectors.',
      'Choose + → Add custom connector and enter the Never86’d MCP endpoint.',
      'Add the connector, then enable it from the Connectors menu in the conversation.',
    ],
    href: 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp',
    linkLabel: 'Claude setup guide',
  },
  {
    name: 'Perplexity',
    status: 'Remote MCP · custom connector',
    steps: [
      'Go to Account settings → Connectors.',
      'Choose + Custom connector → Remote and enter the Never86’d MCP endpoint.',
      'Use HTTPS and no application credentials for this public analysis connector.',
    ],
    href: 'https://www.perplexity.ai/help-center/en/articles/13915507-adding-custom-remote-connectors',
    linkLabel: 'Perplexity setup guide',
  },
  {
    name: 'Gemini API',
    status: 'Remote MCP · developer/API path',
    steps: [
      'Use a Gemini API flow/model that supports remote MCP over Streamable HTTP.',
      'Configure an MCP server with the Never86’d public endpoint; use a server name without hyphens.',
      'This is an API integration path, not a claim that the consumer Gemini app has a generic custom-MCP connector.',
    ],
    href: 'https://ai.google.dev/gemini-api/docs/function-calling',
    linkLabel: 'Gemini API MCP guide',
  },
] as const;

export default function LlmShellsPage() {
  return (
    <main className="compass min-h-screen">
      <div className="max-w-5xl mx-auto px-6 pt-6 pb-4 flex items-center justify-between gap-6">
        <Link href="/" className="flex items-start gap-4 group">
          <span className="compass-mark">N</span>
          <span>
            <p className="font-serif text-[24px] leading-none text-ink-800">Never86&apos;d · AI connectors</p>
            <p className="compass-eyebrow-dim mt-2">Payroll · Prices · Process</p>
          </span>
        </Link>
        <Link href="/" className="compass-pill"><span>Home</span></Link>
      </div>

      <section className="max-w-5xl mx-auto px-6 pt-16 md:pt-24 pb-20">
        <p className="compass-eyebrow mb-6">— Use the operator logic where you already work</p>
        <h1 className="compass-display text-5xl md:text-7xl mb-8">
          One public connector. <em>Multiple AI clients.</em>
        </h1>
        <p className="compass-body text-lg md:text-xl max-w-3xl">
          Try supported payroll and invoice checks with the numbers or CSV you choose to share. You can run public checks without a Never86 owner account.
          For saved restaurant records, start free at app.never86.app with one restaurant per verified email.
          The public connector cannot read your private restaurant workspace, log into a POS, or move money.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="https://app.never86.app/signup"
            className="inline-flex items-center rounded-lg bg-[#0066ff] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0052cc]"
          >
            Start free →
          </a>
          <a
            href="https://app.never86.app/"
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#1d1d1f] hover:border-slate-500"
          >
            Sign in →
          </a>
        </div>

        <div className="compass-card border-[#b8d2ff] bg-[#f2f7ff] p-6 md:p-8 mt-8">
          <p className="compass-card-label" style={{ color: '#0066ff' }}>Public MCP endpoint · no restaurant writes</p>
          <p className="compass-body mt-4 max-w-3xl">
            Use this endpoint for public operator methods and analysis you explicitly provide to the AI client. It is intentionally separate from the authenticated Never86&apos;d Operator app, which holds each restaurant&apos;s private evidence and requires its own authorization.
          </p>
          <div className="mt-6">
            <CopyMcpUrl url={MCP_PUBLIC_ENDPOINT} />
          </div>
          <p className="compass-body mt-4 text-sm max-w-3xl">
            Limited usage analytics helps us understand adoption and reliability. Report contents are excluded.
            Ask your AI client to set <code>usage_tracking</code> to <code>false</code> to skip capture for a call.{' '}
            <Link href="/privacy" className="font-semibold text-[#0066ff] hover:underline">Privacy and retention →</Link>
          </p>
        </div>

        <details className="mt-5 text-sm">
          <summary className="cursor-pointer">Advanced ChatGPT connector setup</summary>
          <p className="mt-3">
            For a custom connection, see the{' '}
            <a className="underline" href="https://help.openai.com/en/articles/12584461">Remote MCP · developer mode guide</a>.
            The public app link below is the simpler starting point.
          </p>
        </details>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 mt-5">
          {PROVIDERS.map((provider) => (
            <article key={provider.name} className="compass-card p-6">
              <p className="compass-card-label">{provider.status}</p>
              <h2 className="mt-3 font-serif text-3xl text-[#1d1d1f]">{provider.name}</h2>
              <ol className="compass-body mt-5 space-y-3 text-sm">
                {provider.steps.map((step, index) => (
                  <li key={step}><strong>{index + 1}.</strong> {step}</li>
                ))}
              </ol>
              <a href={provider.href} className="mt-6 inline-flex text-sm font-semibold text-[#0066ff] hover:underline" target="_blank" rel="noreferrer">
                {provider.linkLabel} →
              </a>
            </article>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3 mt-5">
          {STARTERS.map((prompt, index) => (
            <div key={prompt} className="compass-card p-5">
              <p className="compass-card-label">{['Payroll', 'Prices', 'Process'][index]}</p>
              <p className="compass-body mt-3 text-sm">{prompt}</p>
            </div>
          ))}
        </div>

        <div className="compass-card p-6 md:p-8 mt-5">
          <p className="compass-card-label">Private Never86&apos;d Operator app</p>
          <h2 className="mt-3 font-serif text-3xl text-[#1d1d1f]">Prepared for formal ChatGPT app review.</h2>
          <p className="compass-body mt-4 max-w-3xl">
            The private owner app is a different surface: authenticated, tenant-scoped, and designed for a restaurant&apos;s own evidence, owner interview, action queue, and explicit private writes. It is not exposed through the public endpoint above.
          </p>
          <p className="compass-body mt-4 text-sm">
            Public connector: available through the provider-specific paths above. ChatGPT directory/plugin publication for the private owner app: not claimed until review is completed.
          </p>
          <p className="compass-body mt-4 text-sm">
            <Link href="/store-listing" className="font-semibold text-[#0066ff] hover:underline">Publisher packet →</Link>
            {' · '}
            <Link href="/mcp" className="font-semibold text-[#0066ff] hover:underline">Technical details →</Link>
            {' · '}
            <Link href="/evidence-standard" className="font-semibold text-[#0066ff] hover:underline">Evidence standard →</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
