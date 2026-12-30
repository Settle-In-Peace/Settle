# Dependency Security Audit — 2026-12-30

Verdicts on open Dependabot advisories (Settle-In-Peace/Settle). Method: traced
each package's resolution path in `pnpm-lock.yaml` and mapped it against the
runtime attack surface (API server, web runtime, mobile runtime, build tooling).

## node-forge — 5× HIGH advisories (X.509 name-constraints bypass cluster)

**Disposition: ACCEPTED RISK — non-exploitable path, no upstream fix exists.**

- Advisories have NO patched version — node-forge is effectively unmaintained.
  "Upgrade" is not an available remediation for anyone, anywhere.
- Resolution trace: enters the tree ONLY via `@expo/cli` and
  `@expo/code-signing-certificates` — Expo mobile BUILD tooling.
- The vulnerable code is certificate *verification*. In this tree, forge runs
  at build time on the developer's machine against developer-controlled
  signing material. It never verifies remote peer certificates in the API
  server (not in settle-api's dependency tree at all), never runs in the web
  or mobile runtime, and never touches attacker-controlled input.
- An attacker would need control of the certs fed to our own build process —
  at which point they already own the build machine.
- Pinned to 1.4.4 via root `package.json` override already.
- **Revisit trigger:** if Expo upstream replaces node-forge, take the upgrade;
  if any runtime service ever adds a direct node-forge dependency, re-audit.

## ua-parser-js — MEDIUM ReDoS (Naver regex)

**Disposition: ACCEPTED RISK — browser-bundled transitive, victim-side only.**

- Enters via `fbjs` (legacy Facebook JS lib). Resolved version 1.0.41.
- The ReDoS fires when parsing a maliciously crafted user-agent string. In
  this codebase the parsing happens inside browser bundles — the only victim
  is the user whose own UA is parsed. No server-side parsing path exists.
- No exploit path through the API.

## Dependabot PR triage guidance (open PRs as of this audit)

- PR #36 axios 1.20→1.22 — minor bump, mergeable in normal cycle.
- PRs #33/#34 zod 3→4 — MAJOR version, breaking API changes. Not a security
  fix; requires a deliberate migration pass across DTO validation. Do not
  blind-merge.
- PR #32 stripe 22→23, #27/#30 stripe-js — payment-critical; merge only with
  billing-flow regression test.
- NestJS major bumps (#20/#26/#29) — framework majors, need dedicated migration.
