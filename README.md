# HackVault
*Know What's Built. Build What's Next.*

## Run it (no accounts or keys needed)
Requires Node.js 22 or newer.

    npm install
    npm run build
    npm start          # http://localhost:8080

Demo mode uses an embedded PostgreSQL + pgvector (PGlite, stored in `./data`), local email/password accounts,
vocabulary-based matching and a rule-based Gap Coach. The UI labels each fallback.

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

## Deploy (Cloud Run example)
    gcloud run deploy hackvault --source . --allow-unauthenticated
Set the environment variables (use Secret Manager for keys). Cloud Run's disk is temporary, so set `DATABASE_URL`;
for Cloud SQL, attach the instance and use its socket path in the URL.

## Add real projects
All 48 bundled projects are **fictional** and their links are placeholders. To add verified ones:

    npm run import -- projects.json

Each item: `title, description, problem, audience, features[], tech[], domain, event, year, achievement, team,
githubUrl (or null), sourceUrl`. Run it while the server is stopped if you use the embedded database.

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

## Before real users
Add email verification and password reset (Firebase provides both), per-user storage quotas, moderation for
published ideas, a shared rate limiter if you run more than one instance, and database backups.

## Layout
`shared/` matching, coach, demo data · `server/` API, auth, database · `web/` React app · `tests/`
