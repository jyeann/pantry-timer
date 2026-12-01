# ADR-0005: Household-level subscriptions behind a provider interface, with a signed-event stub

## Context
Plans and limits must be real and enforced by the server, but payment must be a stub: no card, no charge (brief SC13 to SC15, decisions.md). Swapping in a real provider later should not change the services. The tests need renewal and plan end at simulated dates.

## Decision
- **Ownership of the plan.** A subscription belongs to the household (one row per household). The effective plan is derived at read time (Rule 66), so a cancelled plan ends exactly at `current_period_end` without waiting for a job.
- **Interface.** Services call only `BillingProvider`: `createCheckoutSession`, `cancelAtPeriodEnd`, `resume`, `cancelImmediately` and `tick`. The local stub adds `confirmTestCheckout` for the test-mode checkout page.
- **Events.** Every state change becomes a provider-style event (`checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`), signed with HMAC-SHA256 over `t.body`.
  - The events go through `handleBillingEvent()`, the same function `POST /api/billing/webhook` uses: verify the signature (300 s window on the injected clock), dedupe by event id, apply in one transaction.
- **Secret.** `PT_BILLING_WEBHOOK_SECRET`, required in production with no default. In development and test, a random secret per process.
- **Idempotency.** Checkout uses an `Idempotency-Key` header, unique per household. Confirm, cancel and resume are idempotent.
- **Time.** Renewal and plan end run in `tick(clock.now())`, from the scheduler and from the dev "Advance clock to plan end" control.

## Consequences
- **Positive:**
  - The real provider adapter only has to send the same events.
  - Signature, replay and ordering logic is exercised today.
  - Plan state cannot drift from events.
  - Tests control time fully.
- **Negative:**
  - The stub delivers events in process and synchronously, so the network side of real webhooks (retries, out-of-order delivery) is not exercised.
  - Production refuses to start with the stub (needs `PT_STUBS_ACK`), so nothing can be deployed by accident.
  - Who pays after an ownership transfer is unresolved (the plan is cancelled at period end for now).
- **Alternatives considered:**
  - A plan column flipped directly by the checkout handler: simple, but has no provider seam and no idempotency model.
  - Per-user subscriptions: conflicts with "one subscription covers the household".
  - A real provider's test mode: needs an account, keys and network, which are owner decisions.

## Status
Accepted (dark run, LEAD decision; owner not asked)

## Date
2026-12-01
