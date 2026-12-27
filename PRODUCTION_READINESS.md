# Production readiness register

Last reviewed: 2026-12-28

This document separates verified deployment facts from work that still requires account access, user action, or end-to-end testing. A green deployment is not a production-readiness certification.

## Verified at review time

- Repository: `Warrior1012/HackVault`, default branch `main`.
- Frontend: Vercel production deployment reported `READY` for the previously reviewed deployment. The maintenance commit `1b98c168741403bd209679d05b2625e18fb6663c` is being rolled out separately; verify its deployment before treating it as live.
- API: Render web service `hackvault-demo-api` reported active before the maintenance commit; its deployment for the maintenance commit must complete successfully before release.
- Render startup log reported `database: postgres · auth: demo · AI: gemini`.
- Render PostgreSQL database `hackvault-demo-db` reported plan `free`, status `available`, and expiry `2027-01-26T21:36:03Z`.
- The database has an empty external IP allowlist. A read-only database inspection from the connected maintenance environment was therefore blocked. Do not open the database to the public internet just to run an inspection.
- Render build emitted a Vite warning that one or more minified chunks exceed 500 kB. This is a performance investigation item, not proof of a runtime failure.

## Launch blockers

- [ ] Replace demo authentication with configured Firebase Authentication; verify email verification, sign-in, sign-out, password reset, and account isolation in the deployed app.
- [ ] Move the database off the expiring Free plan before 2027-01-26, or export it and restore into a durable managed PostgreSQL service. Preserve the existing database until a restore is verified.
- [ ] Configure and test automated backups. Perform a restore test; a backup setting alone is not evidence of recoverability.
- [ ] Verify real winner records in the deployed database using a permitted private network path. Do not infer import completion from a CSV dry run or local CI test.
- [ ] Test Bixu's Gemini request/response path with a real non-sensitive prompt; confirm timeout, quota, invalid-key, and provider-outage behavior.
- [ ] Test browser voice input and output on supported desktop and mobile browsers, including denied microphone permission, unsupported speech recognition, interruption, and stopping speech. Current voice is browser Speech Recognition/Speech Synthesis, not a guaranteed cross-browser real-time voice stream.
- [ ] Run deployed end-to-end tests for registration/login, private project save/reload, file upload/download, public search, team/community permissions, and deletion.
- [ ] Review privacy notice, consent, retention, account deletion, public submission moderation, abuse reporting, and incident-response ownership before opening to real users.
- [ ] Confirm service plan, availability expectations, resource limits, monitoring, alerting, and a rollback procedure.

## Release gates

A production release requires all of the following:

1. CI passes, including the dependency audit gate, typecheck, tests, and production build.
2. Frontend and API deploy the same intended commit and health checks pass.
3. Real authentication is active; demo authentication is disabled.
4. Persistent database is durable, access-restricted, backed up, and restore-tested.
5. Critical user journeys pass against the deployed environment.
6. No unresolved critical/high security findings; medium findings are triaged with owners and dates.
7. Privacy, moderation, deletion, and operational runbooks are reviewed.

## Safety rules for maintenance

- Never print, copy into source control, or expose environment-variable values or API keys.
- Never make the database publicly reachable to simplify a maintenance query.
- Never run destructive migrations, bulk deletes, or production imports without a verified backup and explicit change plan.
- Prefer additive schema changes and backwards-compatible deploys.
- Do not call a release production-ready based only on a successful build, CI run, or health endpoint.
