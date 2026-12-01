# Spec-approved page: Pantry Timer (pantry-timer-saas-2)

Spec issue: jyeann/pantry-timer#1. The design gate has passed: you added `design-approved` and chose look A.

## Problem and who it is for

A household of two to six people shares one kitchen, and food goes off because nobody sees the same list of what runs out next. Pantry Timer already gives them one shared list on every phone, reminders before food goes off, plans and a test checkout. Today it looks like a rough first draft that an agent chose. This run puts every page into the look you approved, and changes nothing about what the product does.

## Not building

No new feature, page or message. No real payments, real email sending, going live, social sign-in, phone apps, recipes, barcodes or café features. No dark look, because none has been designed (see below). No change to how dates, "Expired" and "Eat first" work.

## The real choices

1. **Restyle what exists, do not rebuild.** All 21 pages keep their behaviour, wording and tests; only their look changes. Alternative: rebuild the pages on a new framework. Trade-off: restyling is far cheaper and keeps 26 browser journeys valid, but any mismatch between the approved pictures and the real pages is fixed by hand, page by page.
2. **Light look only.** The look you approved has no dark version, and the reference site showed none. Today the product follows the device's dark setting. Alternative: design a dark look first, as its own approved step. Trade-off: light only is quick and honest, but people who use dark mode lose it until that step is done. One automated accessibility test must be changed to match, and the change is written down.
3. **The font: ship Inter from our own server (recommended).** The approved pages are drawn in Inter; most phones do not have it. Alternatives: use only the phone's own font (no change to security settings, but the pages will look different from what you approved), or licence the font the reference site uses (closest look, a spend for you). Trade-off: shipping Inter adds one font file and relaxes one security rule from "no fonts" to "fonts from our own server only"; nothing is loaded from another site.
4. **Adopt the measured look values as the product's own.** Muted grey for secondary text, 28 px card corners, 16 px field corners and the soft card shadow were measured from one screenshot or estimated. Alternative: wait for the director to amend the token file first. Trade-off: adopting them lets the build start now; if the director changes a value later it is a one-place edit, checked by an automated test.

### Stack

The stack stays as it is: a plain server on Node with the built-in database and the existing plain-JavaScript pages, no new libraries. Gate support: proven.
- Alternative 1: a Vite and React client (experimental support). Rejected: it needs a build step and a rewrite of every page for a purely visual change.
- Alternative 2: a CSS framework on the same stack (same support). Rejected: it adds a build step and a dependency for a look that is already specified.

Checks the gate would not run here, as in the first SaaS run: the full verify step, mutation testing, test-quality checks, repeat runs and the type check are not available in this sandbox. Unit tests, the 26 browser journeys with accessibility scans and approximate coverage do run. The hidden-test set runs only by hand. You approve this weaker gate by approving this page.

## Screens

The look and all 16 designed pages were approved at the design gate: [design-approved page](https://github.com/jyeann/pantry-timer/blob/claude/friendly-dirac-25fpk0/docs/product/pantry-timer-saas-2/design-approved-page.md). Not asked about again here.

## Done means

- I can sign up, sign in, reset a password and sign out, on pages that look like the approved ones.
- My household's list shows what to eat first with the same words and badges as before, in the new look.
- Every page of the product, including settings, plans, test checkout, reminders, account, invites, terms, privacy, the outbox and the error pages, is in the new look and works exactly as before.
- Every page works at phone width and at larger sizes, with the keyboard alone, with large text, and passes the accessibility scan.
- Nothing is loaded from any other website.
- One person walking through the product next to the approved pictures finds no page that looks like the old design.

## What we're unsure about

- **The brief and the UX notes for this run were written in a cut-down form by the lead agent**, not by the usual scoping and UX agents. Approving this page approves them too; read the brief and UX notes if you want to check.
- **Dark mode is lost** unless you ask for a dark look first.
- **The look was measured from one screenshot** of one page of the reference site. Fifteen of the sixteen designed pages follow it by rule and were never seen on the real site. The near-black value differs a little between the director's file and the screenshot.
- **Some wording on the approved pages is mine**, where the earlier notes gave none (terms and privacy sections, a few state lines, the make-owner dialog). It needs a human read before real use.
- **Static pictures cannot show** dialog focus, closing with Escape, announcements to screen readers, timers or typed confirmations. Those are checked only in the built product.
- **Not checked at all so far:** a real screen reader, other browsers, forced-colour mode, touch devices.
- Hosting, real payments, real email, legal text and a real security review are still your decisions before any launch, as in the first run.

## Who judges each layer

| Layer | Judged by | Why |
|---|---|---|
| problem | owner | the brief for this run was written in a cut-down form and has never been approved by you |
| impression | owner, already done at the design gate; then checks and a side-by-side walk | the look is approved; later checks compare each built page with its approved picture |
| approach | owner | restyle against rebuild, light only, font and security rule are one-way choices |
| correctness | checks | the 26 browser journeys, unit tests and the new look-rule tests, run in this sandbox |
| craft | developer review | code, security (the font rule), accessibility and performance reviewers, then an independent first-time-user walk |
