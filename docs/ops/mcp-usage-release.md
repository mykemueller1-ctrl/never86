# Public MCP usage measurement

## What the report means

The private report at `/admin/mcp-usage` separates completed restaurant analyses,
knowledge/setup calls, needs-input responses, and errors. A successful HTTP response
alone is not a successful analysis. The report deduplicates observed, keyed hashes
of OpenAI subject metadata when present. These are observed IDs, not verified people
or verified outside restaurant operators. Anonymous calls remain separate.

No arguments, uploaded reports, output bodies, raw IDs, IPs, user agents, or
credentials are stored. Source attribution remains `openai_metadata` or `unknown`;
metadata does not authenticate a user or OpenAI origin. Existing restaurant logic
and tool names are preserved.

## Release order

1. Run the focused usage/auth tests, the shared MCP contract tests, TypeScript,
   and a production build. Review the generated tool definitions and privacy page.
2. Apply `drizzle/0006_mcp_usage.sql` to an isolated branch of the existing Neon
   database, verify its three tables and aggregate tests, then apply the same
   additive migration to the existing production database. No request runs DDL.
3. Configure dedicated server secrets in the `never86-main` Vercel project:
   `MCP_USAGE_HMAC_SECRET` (at least 32 bytes, kept stable),
   `MCP_USAGE_REPORT_SECRET`, and `MCP_USAGE_TEST_SECRET` (at least 32 bytes).
   Set `MCP_USAGE_HASH_VERSION=v1`. Never put secret values in source, URLs, logs,
   PRs, or screenshots. The report credential authorizes only the usage API.
4. Keep production `MCP_USAGE_ENABLED=false` while deploying the code and updated
   descriptions, schemas, annotations, and privacy notice. Existing tool names
   and required inputs remain compatible with the prior published snapshot.
5. Confirm OpenAI has accepted the updated published tool definitions, including
   `usage_tracking` and the usage-write annotations. A new server `tools/list`
   response alone is not proof that the published ChatGPT snapshot has updated.
6. After acceptance, enable recording with `MCP_USAGE_ENABLED=true` in production
   and deploy the reviewed commit. Record the activation time in
   `MCP_USAGE_TRACKING_STARTED_AT` when it is known; otherwise the report explicitly
   labels its start as the first observed event. No historical backfill is implied.
7. Verify the exact deployed commit and canonical `https://www.never86.ai` origin.
   Anonymous access to the API must return 401; anonymous HTML must redirect to
   sign-in. A signed ordinary operator must not gain owner-report access.
8. Use only synthetic fixtures for a deployment probe. Send the dedicated test
   credential in `x-never86-usage-test`, never as a URL parameter. Confirm a
   successful analysis is stored and excluded, a tool error is not a completed
   analysis, and `usage_tracking:false` leaves no usage event. A logging failure
   must not change the restaurant calculation result.

The private API is `GET /api/admin/mcp-usage`. It accepts existing exact-owner/admin
authorization or the scoped report bearer. Its timestamps are UTC; the owner UI
renders Central time. The default report is 30 days, with windows up to 90 days.
Tracking disabled, identity hashing missing, and database unavailable are explicit
states; unavailable data never becomes a supported zero.

## Internal-use classification

The report permits owner-authenticated classification of an already observed
subject as `owner`, `team`, `ctap`, or `test`. Each change is audited and applies
retrospectively to reporting without rewriting the event. Do not infer ownership
from names inside uploaded data, an IP, a user agent, or a client-supplied internal
flag. Signed owner sessions and authenticated test requests can be excluded at
capture time.

For a native ChatGPT owner enrollment, compare private recent-event IDs before and
after one explicitly coordinated knowledge-tool call. Only classify the captured
subject if there is one unambiguous matching new event. Ambiguous or absent
metadata stays unknown. A knowledge call does not count as a completed analysis.

## Privacy and retention

Every existing tool accepts `usage_tracking:false` to skip that call. The endpoint
also honors `Sec-GPC: 1` and `_meta["never86/usageOptOut"]: true`. Calculations work
without tracking. Subject and session identifiers use separate HMAC namespaces.
Changing the HMAC key/version can split an observed identity, so rotations must be
documented rather than silently presented as growth.

Public capture is append-only. The authenticated owner `prune` action removes
event records older than 90 days. No automatic cleanup job is scheduled, and
records remain until owner cleanup or a verified privacy deletion. Classification
and audit records persist until that subject's verified deletion. The internal
`deleteMcpUsageForSubject` helper removes only the specified captured pseudonym's
events, classification, and audit records; it is not a public endpoint.

## Disable or roll back

Set `MCP_USAGE_ENABLED=false` and deploy to stop new capture. Existing records can
still be reviewed by the owner. The additive tables are compatible with the prior
application and do not need to be removed during an application rollback. Do not
drop data as part of routine rollback.
