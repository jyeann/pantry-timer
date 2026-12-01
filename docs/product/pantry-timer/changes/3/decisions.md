# Change run 3: real payments (attended, one-way door)

Issue: #3. Branch: change-3-payments. Base: change-1-saas at f176b26.

Request (owner, verbatim): "the payment gate changes from the test stub to a real transaction."

Size: change that touches hard limits - payments, secrets, spend, legal, user data, deploy.
Door: one-way. PR size L or XL, human merge, security-reviewer pass required.

## Owner decisions (typed by the owner)
- 2026-12-01: Change 1 accepted as the base (base commit f176b26), same decision as in changes/2/decisions.md.

## Status
BLOCKED on owner decisions. Nothing is built. No provider chosen, no account created, no price set, no deploy. CR-A (change 2) runs first.

## Gates
design-approved: not yet. spec-approved: not yet. accepted: not yet. Only the owner adds these labels.

## Token ledger
| step | agent | tokens |
|---|---|---|
| setup | lead (this session) | not reported by the harness |
