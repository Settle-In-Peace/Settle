# Consumer Credit-Monitoring Enrollment — implementation spec

**Status: READY TO BUILD. All discovery done — every contract below is verified against live code.**

## The problem (verified by browser test 2026-12-04)

- `/dashboard/credit` consent flow works but dead-ends at `pending` — no way for a consumer to actually become a member
- `CreditBureauController` (`settle-api/src/credit-bureau/credit-bureau.controller.ts`) is class-gated `@UseGuards(JwtAuthGuard, SalesGuard, MfaGuard)` — **staff-only**. Consumers cannot read plans or enroll. Do NOT loosen that guard (it also exposes raw bureau data); build a consumer sibling instead
- Blocks MFSN production verification (reviewer must see enrollment UX) + the entire affiliate revenue loop ($30-120/signup)

## What to build

### 1. API: consumer enrollment controller — `settle-api/src/credit-bureau/consumer-enrollment.controller.ts`

`@Controller('credit-enrollment')`, guard: **JwtAuthGuard only**. All endpoints scoped to `req.user` — never accept email/userId in the body for identity; derive from the JWT. Endpoints:

- `GET /credit-enrollment/plans` — proxy `creditBureauService` plans call (already exists: `GET enrollment/plans{/:planId}` internally; sandbox-verified live: B01A0001 $39.90/mo, B02A0001 $29.90/mo+trial). Return only consumer-safe fields: planId, name, price, trial terms. No internal IDs beyond planId
- `POST /credit-enrollment/start` — accepts consumer identity fields per `StartEnrollmentDto` (reuse the DTO! it exists at `src/credit-bureau/dto/start-enrollment.dto.ts`): firstName, lastName, addressLine1/2, city, region (2-letter), postalCode, dob (MM/DD/YYYY), ssn (9 digits no dashes), number (10-digit mobile), consentURL, planId, password (min 8 — this is the user's MFSN member password, NOT their SIP password — UX must make this clear). Email comes from JWT user. Call the existing service method. Return correlationId + subjectIdentifier — **persist them server-side** (new table or reuse credit_monitor_enrollments metadata) so later steps don't make the client hold them
- `POST /credit-enrollment/send-link` — body: subjectType preference only. Server reads stored correlationId/subjectIdentifier. `redirectUrl` = `https://settleinpeace.com/dashboard/credit/enrolled` (build that simple landing page)
- `POST /credit-enrollment/validate-link` + `POST /credit-enrollment/complete` — correlationId from server-side store
- `POST /credit-enrollment/payment` — `EnrollmentPaymentDto` fields minus correlationId (server-side): cardNumber (13-19 digits), cvv, billingZip, expiryMonth/Year, term (monthly/quarterly/halfyearly/annually — NOT yearly), installment: false always for standard. **Never log card data; never persist it** — pass-through only
- `GET /credit-enrollment/status` — where the user is in the lifecycle (for page reloads mid-flow)

### 2. Web: enrollment wizard — `settle-web/src/app/dashboard/credit/enroll/page.tsx`

Steps (single page, step state machine — follow existingLetterGenerator.tsx patterns; auth via `getToken()` from `@/lib/auth` — NOT raw localStorage keys, that bug is fixed, don't reintroduce):

1. **Plan selection** — fetch `/credit-enrollment/plans`, render cards with real price/trial copy, user picks one
2. **Identity form** — all StartEnrollmentDto fields. SSN field: type password, never display back. Copy: "Your information goes directly to the credit bureau partner (MyFreeScoreNow) — Settle In Peace never stores your SSN or card."
3. **Verification step** — after start succeeds: "We sent a verification link to your email/phone — click it, then return here." Button: "I've verified — continue" → validate-link + complete
4. **Payment form** — card fields per EnrollmentPaymentDto + term selector (default monthly). installment hidden=false
5. **Done** — link to `/dashboard/credit`, enrollment status active once cron/API confirms member

Wire-in: `/dashboard/credit` page currently ends at consent → pending. Change the "Enable Credit Monitoring" target to route to `/dashboard/credit/enroll` instead. Consent checkbox copy stays (it's the FCRA evidence).

### 3. Compliance requirements (non-negotiable)

- No "credit repair" language anywhere; monitoring only
- Price display must include trial terms exactly as the plan data states (negative-option disclosure — FTC ROSCA: the recurring charge must be adjacent to the price, e.g. "$1 7-day trial, then $29.90/month — cancel anytime")
- SSN/card fields: `autoComplete="off"`, no caching, no logging, no analytics events on those fields
- Disclosure that membership is with the bureau partner, billed by them

### 4. Verification gates before done

- API: jest for the new controller (mock service) + live curl through tunnel: plans 200 for customer role, start rejects bad SSN format with 400
- Web: tsc clean; playwright as a real user: dashboard/credit → enroll → plans visible with prices → form renders
- Deploy: api rsync+pm2 restart (works now — tree is opc-owned); web `pnpm cf:build && cf:deploy` with token from repo-root `.env.cloudflare`; verify worker version flipped
- Sandbox end-to-end enrollment with real test data will 400 at start-enrollment (vendor rejects test data in sandbox — EXPECTED, documented by devin-mfsn-activation) — verify the UX chain up to that point, not vendor acceptance

### 5. Context notes

- MFSN vendor reference: `.devin/mfsn-api-reference.md` (authoritative — read it)
- Response normalization was rewritten for real vendor shapes (commit 88705f9) — trust the service layer, don't re-flatten
- `subjectType` is `MDN` not `Sms` for mobile links
- Payment frequencies: monthly/quarterly/halfyearly/annually; `installment` boolean REQUIRED
