# Analysis4U timed advisor access

This implementation is closed by default. Do not enable paid Checkout until the private AI response, durable storage, test-mode Checkout and signed webhook have passed end-to-end verification.

## Preview environment (test only)
Connect a dedicated Upstash Redis database to the Analysis4U Vercel preview. It supplies UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Use distinct data and credentials for production.
- ANALYSIS4U_SESSION_SECRET: random 32+ characters, sensitive, private to this environment.
- ANALYSIS4U_BASE_URL: https://analysis4u-fxde-git-ai-black-belt-preview-final-team.vercel.app
- STRIPE_RESTRICTED_KEY: test/sandbox restricted Stripe key with minimum necessary Checkout Session read/write and Charge read permission (for dispute reconciliation). Never commit the key.
- STRIPE_PRICE_4H: sandbox Price ID for USD 19.99 once.
- STRIPE_PRICE_24H: sandbox Price ID for USD 29.00 once.
- STRIPE_WEBHOOK_SECRET: signing secret of the sandbox webhook event destination.
- ANALYSIS4U_ACCESS_ENABLED and ANALYSIS4U_CHECKOUT_ENABLED: keep unset until the environment and AI are ready; set access to 1 to test free questions first, then checkout to 1 for test-mode purchases.

Configure a Stripe sandbox webhook destination at the preview branch URL + /api/stripe-webhook. Subscribe only to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, charge.refunded, charge.dispute.created. The destination must be reachable by Stripe; use a specifically authorized machine-access URL or integration test rather than disabling all Vercel deployment protection. Verify event signatures; Stripe must receive a 2xx response and the durable store must grant access once. The success page is not proof of payment.

Verify three successful introductory answers then denial; free failed responses don't count. Test a sandbox checkout, confirm payment activates the chosen duration, repeated webhook does not extend it, expiry prevents paid usage, and full refund/dispute revokes the affected grant. Test access-code recovery on a second browser, and verify unauthenticated requests cannot create access. Check the AI Gateway model response, credit availability, project budget, privacy, error handling, test refunds, purchase terms and tax applicability before public launch. Preview uses test keys only, production live keys only.

## Production
Only after test checks pass, configure an isolated production datastore, distinct session secret, production Stripe restricted key, production webhook signing secret, production price IDs and base URL https://analysis4u.net. Register the production webhook destination and verify it; do not enable public Checkout until live AI and durable access are ready. Set a cost budget and verify the applicable tax treatment. Current catalog prices are 19.99 USD for four hours and 29.00 USD for 24 hours; neither is recurring.

This version associates introductory questions with a signed browser cookie (180-day expiration) and limits introduction abuse by network; it does not establish a legal identity. Paid access can be recovered on another computer with its private access code. Full refunds and disputes revoke the affected grant. Customers should keep their private code or contact support with their Stripe receipt if they lose it. Paid rate limit: 30 questions per one-hour window. Activation begins when the successful payment event is fulfilled. No payment is accepted solely on client-side signals.


## Access timer acceptance checks

The advisor header displays the exact server-recorded expiration in the browser's local time zone, including seconds, and a persistent countdown. Reload, tab changes and access-code recovery must not restart the pass. At zero, new paid requests are denied (HTTP 402); users may copy/download existing results, purchase another pass, or explicitly select any remaining complimentary questions. Requests admitted before expiration are allowed to finish; no new paid question may begin at or after expiration. Sandbox and production remain separate.
