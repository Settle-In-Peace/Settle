# Landing Conversion Audit — settleinpeace.com homepage (2026-12-07)

Scope: `settle-web/src/app/page.tsx` (current live build, deployed 2026-12-05 commit `491b1aa`).
Method: cold-visitor read of the full page; fixes are copy-only, staged for owner/lead
approval — nothing deployed. Legal gates applied: no outcome/score promises, real
prices only, no "verified/guaranteed/transparent" language (CuraDebt precedent).

## Fix 1 — Announcement strip dead-ends anonymous traffic into a login wall

- **Where:** top banner Link, `page.tsx` `href="/dashboard/credit"`.
- **Problem:** The first clickable element on the page advertises "$1 trial"
  monitoring to every visitor, but `/dashboard/credit` requires an auth token
  (`getValidAccessToken`, session-expired handling). Cold traffic clicks → login
  wall → bounce. The page's highest-visibility slot converts to zero.
- **Fix:** repoint to `/register` and make the ask explicit.
  - Before: `New: credit monitoring enrollment is live — $1 trial, then $29.90/mo. Track your reports while SI works →`
  - After: `New: credit monitoring is live — $1 trial, then $29.90/mo. Create a free account to enroll →`
- **Why:** same offer, but the click lands on a page an anonymous visitor can
  actually complete. Registration is the real first step of enrollment anyway.

## Fix 2 — "EARLY ACCESS" badge contradicts the live product

- **Where:** hero badge `SI-POWERED DISPUTE ENGINE · EARLY ACCESS`.
- **Problem:** The page simultaneously sells $7.99/letter Sprint Mail and
  $29.90/mo monitoring through real Stripe checkout. "Early access" reads as
  beta/unfinished and undercuts every hard price on the page — it also invites
  "wait until it's done" deferral.
- **Fix:** `SI-POWERED DISPUTE ENGINE · FREE TO START`
- **Why:** replaces a scarcity-denying qualifier with the page's strongest
  verified claim (the dispute software really is $0, stated again in the
  pricing strip) and aligns the badge with the primary CTA.

## Fix 3 — Vague error-rate claim → citable FTC stat

- **Where:** "Sound familiar?" heading: `Millions of reports contain errors.`
- **Problem:** "Millions" is unfalsifiable-fuzzy — technically true, but it
  reads like marketing puffery on a page whose whole pitch is "we don't make
  claims we can't back" (honesty pledge: "no fake reviews, no score promises").
- **Fix:** `Millions of reports contain errors.` → `An FTC study found about 1 in 5 consumers has an error on at least one credit report.`
  Keep the existing second line `Most people never challenge them.` — it now
  lands as a call to action on a sourced stat instead of a shrug on a vague one.
- **Why:** the 1-in-5 figure is the FTC's published finding (2013 credit-report
  accuracy study); sourcing the claim sharpens it and survives our own
  no-unverifiable-claims rule.

## Deferred observations (not fixes)

- H1 "decoded by SI" uses an internal acronym before defining it (FAQ does it
  later). A plain-language variant ("decoded, line by line.") is a candidate for
  a future pass — left out because the hero context + terminal mock partly
  self-explains, and it's a taste call for the owner.
- Portal-logins section costs a full viewport of consumer-facing real estate
  near the bottom; a collapse/link-row would tighten the funnel, but that's a
  layout change, not copy.

## Compliance check on staged fixes

- All prices quoted ($1 trial → $29.90/mo, $7.99/letter) match deployed checkout
  config; FTC stat is externally verifiable; no guarantees of score/deletion
  outcomes; no third-party disparagement. LEGAL-OK.
