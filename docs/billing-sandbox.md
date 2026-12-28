# Stripe sandbox

Disabled unless all test settings are provided. No live purchases, automatic quota enforcement, promotions, trials or production billing. The test preview uses Floe cloud sign-in and server-side Stripe queries. Only a tester with an explicitly mapped test customer can see the Settings section.

1. Set VITE_FLOE_BILLING_SANDBOX to true for a private preview build only. Never put credentials in a VITE variable.
2. Configure FLOE_TEST_ORIGIN as the exact HTTPS preview origin without a trailing slash. Use an authorized Google sign-in origin. Keep STRIPE_TEST_SECRET in server-only secret storage. Only Stripe test keys are accepted.
3. Set FLOE_TEST_CUSTOMERS in server-only settings to a JSON object mapping each tester's internal Floe user ID to a unique Stripe test customer ID. Use synthetic Stripe profiles. No real billing details.
4. Configure STRIPE_TEST_MONTHLY and STRIPE_TEST_ANNUAL as test recurring USD price IDs for $8.99 monthly and $79.99 annually. Enable test customer portal cancellation. Keep a single plan per test customer.
5. Sign in with the test account and open Settings. Test checkout, return to Settings, manage the test subscription and cancel. The status comes from Stripe, never the return URL. If switching plans after opening checkout, allow ten minutes for the checkout retry key to rotate. Close unused sessions.

Before live release, implement durable customer mapping, verified event handling, concurrency control for overlapping checkout sessions, account recovery, server-side feature entitlements and cancellation handling. Confirm plan limits, trial terms, refunds, tax settings and privacy disclosures before collecting payments.
