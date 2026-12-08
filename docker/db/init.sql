-- Camagru schema. Loaded automatically by the postgres container on first start.
-- After changing it, run `make reset` to recreate the database.

CREATE TABLE users (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username           varchar(20)  NOT NULL,
    email              varchar(254) NOT NULL,
    password_hash      text         NOT NULL,
    is_verified        boolean      NOT NULL DEFAULT false,
    notify_on_comment  boolean      NOT NULL DEFAULT true,
    created_at         timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE sessions (
    id_hash     char(64)    PRIMARY KEY,
    user_id     bigint      REFERENCES users (id) ON DELETE CASCADE,
    csrf_token  text        NOT NULL,
    flash       jsonb       NOT NULL DEFAULT '[]',
    expires_at  timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE TYPE token_type AS ENUM ('verify', 'reset', 'email_change');

CREATE TABLE tokens (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type        token_type  NOT NULL,
    token_hash  char(64)    NOT NULL UNIQUE,
    new_email   varchar(254),
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tokens_user_id_idx ON tokens (user_id);

CREATE TABLE images (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    filename    varchar(64) NOT NULL UNIQUE,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX images_created_at_idx ON images (created_at DESC, id DESC);
CREATE INDEX images_user_id_idx ON images (user_id, created_at DESC);

CREATE TABLE likes (
    user_id     bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    image_id    bigint      NOT NULL REFERENCES images (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, image_id)
);
CREATE INDEX likes_image_id_idx ON likes (image_id);

CREATE TABLE comments (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    image_id    bigint        NOT NULL REFERENCES images (id) ON DELETE CASCADE,
    body        varchar(1000) NOT NULL,
    created_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX comments_image_id_idx ON comments (image_id, created_at);
