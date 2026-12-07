-- Public MCP operational metadata only. Apply explicitly; no public-request DDL.
-- Never store tool arguments, uploaded reports, response bodies, raw OpenAI
-- subject/session identifiers, IP addresses, cookies, or authorization headers.
create table if not exists mcp_usage_events (
  id uuid primary key,
  occurred_at timestamptz not null,
  tool_name text not null,
  category text not null check (category in ('analysis', 'knowledge', 'setup')),
  outcome text not null check (outcome in ('success', 'needs_input', 'tool_error', 'protocol_error')),
  completed_analysis boolean not null default false,
  subject_hash text,
  session_hash text,
  source_evidence text not null check (source_evidence in ('openai_metadata', 'unknown')),
  hash_version text not null,
  exclusion_reason text check (exclusion_reason in ('owner_session', 'authenticated_test')),
  environment text not null check (environment in ('production', 'preview', 'development')),
  duration_ms integer not null check (duration_ms >= 0),
  check (not completed_analysis or (category = 'analysis' and outcome = 'success'))
);
create index if not exists mcp_usage_events_occurred_idx on mcp_usage_events (occurred_at);
create index if not exists mcp_usage_events_subject_occurred_idx on mcp_usage_events (subject_hash, occurred_at);

-- Owner-managed classification applies retrospectively without rewriting events.
create table if not exists mcp_usage_exclusions (
  subject_hash text primary key,
  reason text not null check (reason in ('owner', 'team', 'ctap', 'test')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only changes; no raw names, identities, notes, or request metadata.
create table if not exists mcp_usage_exclusion_audit (
  id uuid primary key,
  subject_hash text not null,
  action text not null check (action in ('exclude', 'include')),
  reason text check (reason in ('owner', 'team', 'ctap', 'test')),
  created_at timestamptz not null default now(),
  check ((action = 'exclude' and reason is not null) or (action = 'include' and reason is null))
);
create index if not exists mcp_usage_exclusion_audit_subject_idx on mcp_usage_exclusion_audit (subject_hash, created_at);
