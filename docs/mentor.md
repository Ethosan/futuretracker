# Pip operations

Pip is an optional journal coach. The local view works without provider credentials. The Cloudflare Pages function needs the Floe D1 binding, both SQL migrations, and a server-only DEEPSEEK_API_KEY. Removing the key disables paid chat on the next deployment. A nonempty FLOE_MENTOR_USERS value narrows access to a comma-separated list of verified Floe user IDs. With that variable unset, all authenticated Cloud users can opt in.

## Data flow

- On opening chat, the Cloud client checks availability. No journal fields or question are needed for this check.
- Consent is per chat. Changing scope or follow-up sharing resets consent. The server requires a versioned opt-in on each request. It rejects extra fields, including alternate owner IDs. Account selection narrows the authenticated user's records.
- Question-only mode sends the question, tone and goal. Optional follow-ups include the last substantive question. Account and whole-journal modes add numeric summaries of synced results. The whole-journal view spans stages. These summaries exclude backtests and paper trades. They are not live equity or payout approval.
- DeepSeek has no access to tools, SQL, administrative functions or credentials. Only the application can read scoped records or charge usage. Provider output is validated and rendered as text. Topic checks and model instructions are layered filters and can misclassify questions.
- No prompt or response is saved in Floe's database. Keep request bodies, tokens and provider replies out of tracing and error logs. The usage table holds a hashed subject and timestamp. Expired counters are deleted on the next qualifying attempt. If retiring the feature, arrange final removal of expired counters.
- Requests are limited to five per rolling minute and thirty per rolling day per user, and three hundred per rolling day sitewide. A reserved attempt counts even on provider failure. Limits bound calls, not currency. Monitor provider charges and disable the key on unexpected activity.

## Privacy review

Before allowing real personal data, document the provider's API-specific processing location, retention, training terms, subprocessors, deletion procedure and safeguards for overseas transfers. Review changes to those terms. A checkbox alone does not establish PDPA compliance. Route access, correction, withdrawal and deletion requests to the published support contact. Verify ownership before action. For suspected exposure, suspend provider access, preserve minimal incident evidence, assess affected people and applicable reporting duties, and coordinate with the provider.

## Verification

Run the mentor API tests with Node's test runner. They use SQLite and synthetic journals. The browser script uses mock responses and verifies local fallback, sharing choices, clearing and isolation. No real key is needed for those checks.
