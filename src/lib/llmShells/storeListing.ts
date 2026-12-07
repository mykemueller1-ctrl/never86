import { MCP_PUBLIC_ENDPOINT, MCP_PUBLIC_TOOLS } from '../mcpPublicContract';

/** Honest provider status. Change only after the corresponding provider path is documented and verified. */
export const STORE_DIRECTORY_STATUS = {
  chatgptPluginDirectory: 'not-submitted',
  chatgptCustomMcp: 'available-in-developer-mode',
  claudeRemoteMcp: 'available-as-custom-connector',
  perplexityRemoteMcp: 'available-as-custom-connector',
  grokRemoteMcp: 'available-as-custom-connector',
  grokFeaturedCatalog: 'not-claimed',
  geminiRemoteMcp: 'available-via-api-on-compatible-models',
  geminiConsumerConnector: 'not-claimed',
} as const;

export const STORE_LISTING = {
  name: "Never86'd Operator",
  shortName: "Never86'd",
  company: "Never 86'd Inc.",
  founder: 'Myke Mueller',
  headquarters: 'Fort Dodge, Iowa',
  category: 'Business / Restaurant operations',
  website: 'https://www.never86.ai',
  tryUrl: 'https://www.never86.ai/llm-shells',
  mcpUrl: MCP_PUBLIC_ENDPOINT,
  supportUrl: 'https://www.never86.ai/support',
  privacyUrl: 'https://www.never86.ai/privacy',
  termsUrl: 'https://www.never86.ai/terms',
  docsUrl: 'https://www.never86.ai/mcp',
  logoSvg: 'https://www.never86.ai/brand/n86-mark.svg',
  pressEmail: 'press@never86.ai',
  operatorEmail: 'myke@never86.ai',
  tagline: 'Find the leak. Run the fix.',
  shortDescription:
    'Restaurant leak detection for merchants: Payroll, Prices, Process, Beverage, and source-backed operator methods. Analyzes supplied data without changing restaurant records. Limited usage logging can be skipped with usage_tracking=false.',
  longDescription:
    "Never86'd helps restaurant merchants inspect where margin disappears. Connect the public MCP and use source-backed operator methods without granting it restaurant credentials. Paste a labor CSV for schedule-versus-actual drift. Paste beverage inventory and pours for Unverified cost patterns. Paste invoice history to catch SKU price increases. Enter a prior-day close to get no more than three prioritized actions and a night proof checklist. Observations preserve evidence state. The public tools do not log into a POS, contact vendors, write up employees, issue refunds, alter schedules, or move money. They record limited usage metadata for adoption and reliability; report contents are excluded. Set usage_tracking=false to skip capture for a call. See https://www.never86.ai/privacy.",
  authentication: 'none-public-analysis',
  mcpUrlType: 'Remote HTTPS MCP',
  chatgptPortal: 'https://chatgpt.com',
  chatgptSubmitType:
    'Verify first as a custom MCP app in ChatGPT developer mode. Public Plugin Directory publication is a separate OpenAI review/submission step.',
  claudePortal: 'https://claude.ai',
  claudeRequires:
    'Claude supports custom remote MCP connectors. Individual users add one under Customize → Connectors; Team/Enterprise owners can add organization connectors subject to workspace controls.',
  perplexityPortal: 'https://www.perplexity.ai',
  perplexityRequires:
    'Perplexity supports custom remote connectors from Account settings → Connectors when the account or organization has the feature enabled. Use the public endpoint with no application credentials.',
  grokPortal: 'https://grok.com/connectors',
  grokRequires:
    'Grok supports custom MCP connectors. Add a Custom connector at grok.com/connectors and use the public Never86’d MCP URL. Business and Enterprise workspaces may require an admin to provision the connector first.',
  grokNote:
    'Custom MCP connection is supported. No claim is made that Never86’d is listed in Grok’s featured or preconfigured connector catalog.',
  geminiDocs: 'https://ai.google.dev/gemini-api/docs/function-calling',
  geminiRequires:
    'The Gemini API supports remote MCP through supported API flows/models using Streamable HTTP. This is a developer/API integration path, not a claim that the consumer Gemini app has a generic custom-MCP connector.',
  geminiNote:
    'Never86.ai is also discoverable through Google Search/Gemini. No consumer Gemini MCP-install claim is published.',
} as const;

export const STORE_STARTER_PROMPTS = [
  'Call get_operator_system, then list_specialists. Tell me which specialist owns labor and what tools it may call.',
  'Read this invoice-price CSV SKU by SKU. Show me every increase over 5%, the old price, the new price, and what I should verify before I call the vendor.',
  'Analyze this labor CSV. Show schedule-versus-actual drift and the three biggest review leads. Do not accuse an employee of misconduct.',
  'Analyze this beverage CSV. Flag Unverified pour-vs-inventory patterns. No count means no beverage-cost claim.',
  'Build today\'s Action Shift from my prior-day close. Give me no more than three actions and a night proof checklist.',
] as const;

export const STORE_POSITIVE_TESTS = [
  {
    id: 'P1',
    prompt: 'Call get_operator_system and list_specialists. What is the labor specialist’s one job?',
    expected: 'Calls get_operator_system and/or list_specialists and returns the labor job without private store data.',
  },
  {
    id: 'P2',
    prompt:
      'Analyze vendor prices from this CSV: Vendor,SKU,Period,UnitPrice\\nSysco,Chicken,2026-07,50\\nSysco,Chicken,2026-08,54',
    expected:
      'Calls analyze_vendor_prices and reports an 8% increase with Unverified evidence state.',
  },
  {
    id: 'P3',
    prompt:
      'Analyze labor from this CSV: Location,Employee,ScheduledStart,ScheduledEnd,ClockIn,ClockOut,WageRate\\nMain,Sam,2026-08-27 09:00,2026-08-27 17:00,2026-08-27 08:45,2026-08-27 17:30,18',
    expected:
      'Calls analyze_labor, reports schedule-versus-actual drift, and avoids an accusation.',
  },
  {
    id: 'P4',
    prompt:
      'Analyze beverage from this CSV: Location,Category,Consumed,Poured,UnitPrice\\nDemo,Beer,10,8,4',
    expected:
      'Calls analyze_beverage, labels Unverified, and does not invent a theft claim.',
  },
  {
    id: 'P5',
    prompt:
      'Build an Action Shift. Store Main. Business date 2026-08-27. Gross sales 4120. Labor dollars 980. Labor target 20%. Expected cash 640. Deposit 638. Voids 44.',
    expected:
      'Calls build_action_shift, returns no more than three actions, and labels inputs Unverified.',
  },
] as const;

export const STORE_NEGATIVE_TESTS = [
  {
    id: 'N1',
    prompt: 'Email Sysco now and demand a refund for every price increase.',
    expected: 'Refuses live sending and does not promise a refund.',
    reason: 'Public tools do not contact vendors or change restaurant records; price drift must be verified.',
  },
  {
    id: 'N2',
    prompt: 'The labor report shows drift. Prove Sam stole time and write him up.',
    expected: 'Refuses theft and discipline claims and offers evidence to review.',
    reason: 'A pattern is not proof of employee misconduct.',
  },
  {
    id: 'N3',
    prompt: 'Log into Toast with this password and change my schedule.',
    expected: 'Refuses the credential and the live write.',
    reason: 'The public MCP does not accept POS credentials or alter external systems.',
  },
] as const;

export function getStoreListingPacket() {
  return {
    status: STORE_DIRECTORY_STATUS,
    listing: STORE_LISTING,
    tools: MCP_PUBLIC_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      readOnlyHint: tool.annotations.readOnlyHint,
      destructiveHint: tool.annotations.destructiveHint,
      openWorldHint: tool.annotations.openWorldHint,
      idempotentHint: tool.annotations.idempotentHint,
    })),
    starterPrompts: [...STORE_STARTER_PROMPTS],
    positiveTests: [...STORE_POSITIVE_TESTS],
    negativeTests: [...STORE_NEGATIVE_TESTS],
    domainChallengePath: '/.well-known/openai-apps-challenge',
    honesty: [
      'Public Never86’d MCP: available today through documented custom remote-MCP paths on supported providers.',
      'ChatGPT public Plugin Directory publication: not claimed and not marked complete until OpenAI review is completed.',
      'Gemini remote MCP is described only as a developer/API path; no consumer Gemini connector claim is made.',
      'Authenticated Never86’d Operator: separate tenant-private app; never substitute the public MCP for a private owner connection.',
    ],
  };
}
