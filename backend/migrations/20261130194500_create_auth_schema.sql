CREATE SCHEMA kanba;

CREATE TABLE kanba.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_name_not_empty CHECK (length(trim(name)) > 0),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);

CREATE TABLE kanba.login_attempts (
  email varchar(254) PRIMARY KEY,
  failed_attempts smallint NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT login_attempts_failed_attempts_range
    CHECK (failed_attempts BETWEEN 0 AND 5)
);

CREATE TABLE kanba.security_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type text NOT NULL
    CHECK (event_type IN ('login_failed', 'account_locked', 'access_denied')),
  user_id uuid REFERENCES kanba.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX security_events_created_at_idx
  ON kanba.security_events (created_at);

CREATE TABLE kanba.revoked_tokens (
  jti uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES kanba.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX revoked_tokens_user_id_idx
  ON kanba.revoked_tokens (user_id);
