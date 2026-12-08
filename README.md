# Camagru

A small web app for taking webcam photos with overlay images, sharing them in a public gallery, and liking and commenting on them.

## Run it

```sh
make env    # creates .env from .env.example with random secrets (first run only)
make up     # same as: docker compose up --build -d
```

- App: http://localhost:8080
- Mailpit (catches every outgoing email in dev): http://localhost:8025

Other commands: `make logs`, `make down`, `make reset` (also deletes the database and uploads).

## Stack

- **Server:** Node.js 26 LTS with built-in modules only (`node:http`, `node:crypto`, `node:zlib`, `node:fs`). No framework: the router, templates, sessions and multipart parser are written in this repo.
- **Client:** plain HTML, CSS and JavaScript with browser APIs only.
- **Database:** PostgreSQL 18.
- **Web server:** Nginx as a reverse proxy and static file server.

### npm dependencies and their PHP standard library equivalents

The subject allows a library only if PHP's standard library has an equivalent.

| Package | Used for | PHP equivalent |
|---|---|---|
| `pg` | PostgreSQL driver | PDO (`pdo_pgsql`) |
| `nodemailer` | Sending email over SMTP | `mail()` |

## Security

| Threat | How it's handled |
|---|---|
| Stolen password database | Passwords hashed with `crypto.scrypt` and a per-user salt |
| SQL injection | Every query is parameterized (`$1`, `$2`); no string building |
| XSS | Templates escape every value by default; client JS uses `textContent`; strict Content-Security-Policy with no inline scripts |
| CSRF | Per-session token required on every POST (form field or `X-CSRF-Token` header); `SameSite=Lax` cookie |
| Malicious uploads | Only PNGs are accepted, fully decoded by our own codec, size and dimension limits, re-encoded before saving under a random name |
| Accessing others' data | Ownership checks on delete and profile; editor and profile need a login |
| Session theft | Random 32-byte ids stored hashed, `HttpOnly` cookie, new id on login/logout/password change |
| Account enumeration | Same answers and timing for unknown users on login, sign-up and password reset |
| Brute force | Rate limits on login, sign-up, reset, comments and uploads (keyed on the real client IP set by Nginx) |
| Secrets in git | Only `.env.example` is committed; `.env` is git-ignored |

## Tests

```sh
cd app && node --test
```

## Layout

```
compose.yaml         nginx, app, db, mailpit
docker/              nginx config, app Dockerfile, database schema
app/server.js        HTTP entry point
app/src/core/        router, templates, database, HTTP helpers
app/src/controllers/ request handlers
app/src/views/       page templates
app/public/          CSS, client JS, overlays, favicon
```
