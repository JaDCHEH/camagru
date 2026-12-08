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
