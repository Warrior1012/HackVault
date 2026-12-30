# HackVault
*Know What's Built. Build What's Next.*

## Run it (no accounts or keys needed)
Requires Node.js 24.x (the version pinned by the package engine and CI).

    npm install
    npm run build
    npm start          # http://localhost:8080

Demo mode uses an embedded PostgreSQL + pgvector (PGlite, stored in `./data`), local email/password accounts,
vocabulary-based matching and a rule-based Gap Coach. Bixu has a deterministic fallback when Gemini is not configured. The UI labels each fallback.

Development: `npm run dev:api` in one terminal, `npm run dev:web` in another. Tests: `npm test`.

## Connect real services
Copy `.env.example` to `.env`, fill in what you have and restart.

**Gemini.** Create a key in Google AI Studio and set `GEMINI_API_KEY`. Matching switches to embeddings and the
Gap Coach to Gemini. Project embeddings are generated on the first analysis. If Gemini fails, the app falls back and says so.
Idea text and retrieved project text are sent to Google; tell your users, and check the data terms of your tier.

**PostgreSQL (Cloud SQL or any host).**
1. Create a PostgreSQL 15+ database.
2. As an admin user run `CREATE EXTENSION vector;`.
3. Set `DATABASE_URL`. The app's user needs `CREATEROLE` on first start, to create the `hackvault_app` role
   that row-level security applies to. Tables are created automatically.

**Firebase Authentication.**
1. Create a Firebase project and a Web app.
2. Authentication → Sign-in method: enable Email/Password and Google.
3. Authentication → Settings → Authorized domains: add your deployed domain.
4. Set `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID`.
Demo accounts and their data do not carry over to Firebase accounts.

## Bixu and community features

- Bixu AI Idea Lab supports text chat, browser speech input/output, PPT and pitch coaching, judge preparation, and idea/MVP guidance. Voice supports English (India) and Hindi (India), optional automatic spoken replies, and a manual stop control. Speech support depends on the browser and installed system voices.
- Bixu chat accepts natural free-text requests in English, Roman Hindi/Hinglish and Hindi (Devanagari), without fixed command syntax. Lightweight local intent normalization recognises common Hinglish phrases, spelling variants and short contextual follow-ups. The original message is passed unchanged to the AI provider with an inferred language hint; the model is instructed to answer in the matching language and script.
- With a configured AI provider, Bixu uses the language model for open-ended natural-language understanding. Without a provider key, it falls back to deterministic templates and task rules, so open-ended understanding is limited in that mode.
- ZIP, TXT and Markdown project inspection is available when Gemini is configured. ZIP extraction is bounded, skips dependency/build folders, never executes files, and validates extracted fields against verbatim evidence snippets.
- Raw Bixu uploads are processed in memory and are not persisted. Bixu chat messages are purged after 24 hours. A short idea summary is retained only after explicit user consent and can be deleted from Learning Memory.
- Browser voice input is provided by the browser's speech-recognition service and may be processed by that provider; users should not dictate passwords or sensitive information. Speech playback uses browser/device speech voices and does not require a paid speech API key.
- API rate limits are stored in PostgreSQL and shared across service instances. Each account can store up to 20 project files and 25 MiB total; each individual upload is limited to 5 MiB.
- Saved summaries are retrieved as private context; this is not model fine-tuning or training of foundation-model weights.
- Team Finder is opt-in. Public profile fields exclude email. Direct messages are available after a team request is accepted.
- Winner Arena uses searchable project cards. Bundled records remain fictional demo examples.

When Gemini is enabled, Bixu prompts, saved summaries and extracted upload text are sent to Google for processing. See the in-app Privacy page before enabling Gemini for real users.

## Deploy (Cloud Run example)
    gcloud run deploy hackvault --source . --allow-unauthenticated
Set the environment variables (use Secret Manager for keys). Cloud Run's disk is temporary, so set `DATABASE_URL`;
for Cloud SQL, attach the instance and use its socket path in the URL.

## Import real hackathon records
All 48 bundled projects are **fictional** and their links are placeholders. A statewise winners dataset is provided as `hackvault_india_statewise_2024_2026_india_winners.csv`.

Preview its import first (dry-run; no CSV records are written):

    npm run import:csv -- hackvault_india_statewise_2024_2026_india_winners.csv

Apply the validated upsert explicitly:

    npm run import:csv -- hackvault_india_statewise_2024_2026_india_winners.csv --apply

The importer preserves college, city, state, source type, source URL, event, year and award text. Missing audiences/features are left empty instead of being fabricated. Rows without a project title, valid year, state or source URL are rejected with row numbers; review and correct those in the source CSV before re-running. Imports use stable source-derived IDs and update matching rows on re-run. Imported records are not independently verified by HackVault: `GitHub claim` sources are explicitly retained as that source type.

The current CSV contains 76 rows; 63 qualify for import and 13 are rejected because 12 lack a project title and one lacks a usable year. State pins use approximate state-capital map anchors; the original city text is retained on project pages.

The JSON importer remains available for curated records:

    npm run import -- projects.json

Each JSON item: `title, description, problem, audience, features[], tech[], domain, event, year, achievement, team, githubUrl (or null), sourceUrl`.

## Scoring
Candidates: 30 nearest vectors (pgvector) plus 30 full-text hits. Score: semantic 45%, keyword 15%, problem 15%,
features 15%, audience 5%, technology 5%. Close ≥ 55, Partial ≥ 30. Weights and cut-offs are hand-set in
`shared/match.ts` and not validated; tune them on labelled pairs, especially after enabling Gemini.

## Security and privacy
- Private tables use forced row-level security; user requests run as a restricted database role.
- Version history cannot be updated through the app role. Deleting an idea removes its history and files.
- Ideas reach the public index only through explicit publish consent, and can be unpublished.
- File hashes show a file is unchanged since upload. They are not proof of authorship or an independent timestamp.
- Uploaded files are not virus-scanned. Judge View is open to every signed-in user and shows only public projects.

## Production launch blockers
The code now includes shared PostgreSQL-backed API rate limits and account-level project-file quotas. The deployed Render services are currently on Free plans, which are prototype/demo infrastructure rather than production infrastructure: free web services spin down after 15 minutes idle, and Free Postgres expires 30 days after creation and has no managed backups. Upgrade the database before its expiry, export and restore-test backups, and use a non-Free backend service before inviting real users.

Firebase email verification and password-reset flows are implemented in the app, and the API rejects unverified Firebase identities. They are not active on the current Render deployment: configure `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_APP_ID` before enabling real accounts. The current deployment still reports `auth: demo`, so do not invite real users yet. Add a moderation/review workflow for public submissions, define abuse reporting and account deletion policies, and run a security/privacy review.

## Layout
`shared/` matching, coach, demo data · `server/` API, auth, database · `web/` React app · `tests/`
