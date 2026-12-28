CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket text NOT NULL, subject_hash text NOT NULL, hits int NOT NULL DEFAULT 0 CHECK (hits >= 0),
  reset_at timestamptz NOT NULL, PRIMARY KEY (bucket, subject_hash)
);
CREATE INDEX IF NOT EXISTS api_rate_limits_reset ON api_rate_limits (reset_at);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY, email text, name text NOT NULL, password_hash text,
  provider text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS users_local_email ON users (lower(email)) WHERE provider = 'local';

ALTER TABLE users ADD COLUMN IF NOT EXISTS handle text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_key text NOT NULL DEFAULT 'orbit';
ALTER TABLE users ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS looking_for_team boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS discoverable boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS users_handle_unique ON users (lower(handle)) WHERE handle IS NOT NULL;

CREATE TABLE IF NOT EXISTS team_requests (
  id text PRIMARY KEY, from_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message text NOT NULL, event_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_user_id <> to_user_id)
);
CREATE INDEX IF NOT EXISTS team_requests_inbox ON team_requests (to_user_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS team_requests_outbox ON team_requests (from_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS community_conversations (
  id text PRIMARY KEY, user_a text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (user_a < user_b), UNIQUE (user_a,user_b)
);
CREATE TABLE IF NOT EXISTS community_messages (
  id text PRIMARY KEY, conversation_id text NOT NULL REFERENCES community_conversations(id) ON DELETE CASCADE,
  sender_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(body) <= 3000), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_messages_thread ON community_messages (conversation_id,created_at);


CREATE TABLE IF NOT EXISTS hackathon_events (
  id serial PRIMARY KEY, name text NOT NULL UNIQUE, is_demo boolean NOT NULL DEFAULT false);

CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY, slug text NOT NULL UNIQUE, title text NOT NULL, description text NOT NULL,
  problem text NOT NULL, audience text NOT NULL, features text[] NOT NULL, tech text[] NOT NULL,
  domain text NOT NULL, event_id int NOT NULL REFERENCES hackathon_events(id), year int NOT NULL,
  achievement text NOT NULL, team_name text NOT NULL, github_url text, source_url text,
  college text, city text, state text, source_type text,
  is_demo boolean NOT NULL DEFAULT false, published_by text REFERENCES users(id) ON DELETE CASCADE,
  search tsvector NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE projects ADD COLUMN IF NOT EXISTS college text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS source_type text;
CREATE INDEX IF NOT EXISTS projects_search ON projects USING gin (search);
CREATE INDEX IF NOT EXISTS projects_filters ON projects (domain, event_id, year, achievement);
CREATE INDEX IF NOT EXISTS projects_state_year ON projects (state, year) WHERE state IS NOT NULL;

CREATE TABLE IF NOT EXISTS project_embeddings (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE, model text NOT NULL,
  embedding vector(768) NOT NULL, PRIMARY KEY (project_id, model));
CREATE INDEX IF NOT EXISTS project_embeddings_hnsw ON project_embeddings USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS teams (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, name text NOT NULL,
  UNIQUE (id, user_id));
CREATE TABLE IF NOT EXISTS team_members (
  id text PRIMARY KEY, team_id text NOT NULL, user_id text NOT NULL,
  name text NOT NULL, email text NOT NULL, role text NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES teams (id, user_id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS idea_checks (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, idea jsonb NOT NULL,
  mode text NOT NULL, model text NOT NULL, notice text, coach jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (id, user_id));
CREATE INDEX IF NOT EXISTS idea_checks_user ON idea_checks (user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS similarity_results (
  check_id text NOT NULL, user_id text NOT NULL, project_id text NOT NULL, rank int NOT NULL,
  overall int NOT NULL CHECK (overall BETWEEN 0 AND 100), category text NOT NULL, detail jsonb NOT NULL,
  PRIMARY KEY (check_id, rank),
  FOREIGN KEY (check_id, user_id) REFERENCES idea_checks (id, user_id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS saved_ideas (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL,
  team_id text NOT NULL, consent_at timestamptz, published_project_id text REFERENCES projects(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id), FOREIGN KEY (team_id, user_id) REFERENCES teams (id, user_id));
CREATE INDEX IF NOT EXISTS saved_ideas_user ON saved_ideas (user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS idea_versions (
  id text PRIMARY KEY, idea_id text NOT NULL, user_id text NOT NULL, version int NOT NULL,
  content jsonb NOT NULL, note text NOT NULL, content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (idea_id, version),
  FOREIGN KEY (idea_id, user_id) REFERENCES saved_ideas (id, user_id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS uploaded_documents (
  id text PRIMARY KEY, idea_id text NOT NULL, user_id text NOT NULL, filename text NOT NULL,
  mime text NOT NULL, size int NOT NULL, sha256 text NOT NULL, bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (idea_id, user_id) REFERENCES saved_ideas (id, user_id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS documents_idea ON uploaded_documents (idea_id);

CREATE TABLE IF NOT EXISTS bixu_threads (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id,user_id)
);
CREATE INDEX IF NOT EXISTS bixu_threads_user_updated ON bixu_threads (user_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS bixu_messages (
  id text PRIMARY KEY, thread_id text NOT NULL, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')), content text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (thread_id,user_id) REFERENCES bixu_threads (id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS bixu_messages_thread_time ON bixu_messages (thread_id,created_at);
CREATE TABLE IF NOT EXISTS bixu_memories (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL, summary text NOT NULL CHECK (length(summary) <= 2000),
  consent_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bixu_memories_user ON bixu_memories (user_id,created_at DESC);

-- Bixu long-term preferences and private presentation/document workspace.
CREATE TABLE IF NOT EXISTS bixu_preferences (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  auto_memory_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bixu_documents (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id text REFERENCES bixu_documents(id) ON DELETE CASCADE,
  filename text NOT NULL,
  mime text NOT NULL,
  size integer NOT NULL CHECK (size >= 0 AND size <= 8388608),
  sha256 text NOT NULL,
  bytes bytea NOT NULL,
  kind text NOT NULL CHECK (kind IN ('source','artifact')),
  extracted_text text NOT NULL DEFAULT '',
  analysis jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bixu_documents_user ON bixu_documents (user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bixu_documents_parent ON bixu_documents (parent_id);

-- Row-level security: user requests run as this role, which sees only its own rows.
DO $$ BEGIN CREATE ROLE hackvault_app NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT hackvault_app TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO hackvault_app;
GRANT SELECT ON projects, hackathon_events, project_embeddings TO hackvault_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams, team_members, idea_checks, similarity_results, saved_ideas, uploaded_documents, bixu_threads, bixu_messages, bixu_memories, bixu_preferences, bixu_documents TO hackvault_app;
-- Versions are append-only: no UPDATE, and rows disappear only when the whole idea is deleted.
GRANT SELECT, INSERT ON idea_versions TO hackvault_app;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['teams','team_members','idea_checks','similarity_results','saved_ideas','idea_versions','uploaded_documents','bixu_threads','bixu_messages','bixu_memories','bixu_preferences','bixu_documents'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS owner_only ON %I', t);
    EXECUTE format($p$CREATE POLICY owner_only ON %I TO hackvault_app
      USING (user_id = current_setting('app.user_id', true))
      WITH CHECK (user_id = current_setting('app.user_id', true))$p$, t);
  END LOOP;
END $$;
