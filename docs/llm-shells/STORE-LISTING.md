# 1-click store listing

Operators search Never86'd inside ChatGPT or Claude and click Install.
They do not paste a URL. Community Tap managers do not file this.

This is a Never 86'd Inc. publisher job. Do not claim listed until Published.

## Status

| Directory | Path | Status |
|---|---|---|
| ChatGPT Plugin Directory | https://platform.openai.com/plugins → Create → With MCP | **packet ready · not submitted** |
| Claude Connectors Directory | https://claude.ai/admin-settings/directory/submissions/new | **not submitted** · needs Team/Enterprise |
| Grok featured catalog | none | no public submit form |
| Gemini consumer connectors | none | partnership-only |

Filing packet: `chatgpt-app-submission.json` + `/store-listing`. Tools include knowledge (`get_operator_system`, `list_specialists`, …) and analysis (`analyze_labor`, `analyze_beverage`, `analyze_vendor_prices`, `build_action_shift`). Still a human publisher click — do not claim Published.

## Publisher form fields

- Name: Never86'd Operator Intelligence
- MCP: https://www.never86.ai/api/mcp
- Auth: none (public analysis; no restaurant writes)
- Usage: limited metadata is recorded by default; `usage_tracking: false` skips capture for a call.
- Website: https://www.never86.ai
- Privacy: https://www.never86.ai/privacy
- Terms: https://www.never86.ai/terms
- Support: https://www.never86.ai/press
- Logo: https://www.never86.ai/brand/n86-mark.svg (export PNG if the form rejects SVG)

## Who clicks Submit

Never 86'd Inc. OpenAI org: Apps Management write + verified identity.
Not Kenzy. Not CTAP. Not a one-seat manager.
Claude needs a Team or Enterprise org. Grok/Gemini have no form.

## After submit

Review is a queue. Flip `STORE_DIRECTORY_STATUS` in `src/lib/llmShells/storeListing.ts` only when the directory shows Published.
