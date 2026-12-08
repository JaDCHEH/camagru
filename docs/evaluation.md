# Evaluation walkthrough

How to show each point of the subject (v4.1) during the defense. Start from a clean state:

```sh
docker compose down -v
docker compose up --build -d
docker compose logs          # prints nothing: no errors, warnings or log lines
```

Open http://localhost:8080 (app) and http://localhost:8025 (Mailpit, the test inbox). Keep the browser console open the whole time: it stays empty. Use two browsers (or a private window) to act as two users.

## General rules

| Subject point | Where to look |
|---|---|
| No errors, warnings or logs (server or client) | `docker compose logs` is empty; browser console is empty on every page |
| Server functions must have a PHP stdlib equivalent | Node built-ins only, plus `pg` (≈ PDO) and `nodemailer` (≈ `mail()`). See `app/package.json` and the README table |
| Client: HTML, CSS, JS with browser APIs only | `app/public/js/editor.js`, no libraries; no CSS framework |
| Up-to-date containerization, one command | `compose.yaml` (Compose v2, Node 26 LTS, PostgreSQL 18, Nginx stable) |
| Credentials only in a git-ignored `.env` | `.gitignore` lists `.env`; only `.env.example` (no real values) is committed |
| Structured application (MVC) | `app/src/controllers`, `app/src/models`, `app/src/views`, `app/src/core` |
| Firefox ≥ 41, Chrome ≥ 46 | Plain ES5-style client JS with fallbacks for `getUserMedia`, `srcObject` and `canvas.toBlob` |

## Common features

| Subject point | How to show it |
|---|---|
| Header, main section, footer | Every page |
| Works on mobile / small screens | Browser dev tools, 375px wide: gallery, editor, forms reflow; no sideways scrolling |
| Form validation | Sign up with `ab` / `bad-email` / `weak`: each field shows its own error. Also validated on the server |

## Security (mandatory)

| Not allowed | How it's prevented | How to show it |
|---|---|---|
| Plain passwords in the database | `crypto.scrypt` + salt (`app/src/core/password.js`) | `docker compose exec db sh -c 'PGPASSWORD=$POSTGRES_PASSWORD psql -U $POSTGRES_USER -d $POSTGRES_DB -c "select username, password_hash from users"'` shows `scrypt$...` |
| HTML/JS injection | Auto-escaping templates (`app/src/core/view.js`), `textContent` in JS, strict CSP | Comment `<script>alert(1)</script>`: it shows as text |
| Unwanted uploads | Only PNG, decoded by our codec, size and dimension limits, re-encoded, random filename | Rename a `.php` or `.html` file to `.png` and upload it via the API: rejected with a clear message |
| Altering SQL queries | Parameterized queries only (`$1`, `$2`) | Log in with username `' OR '1'='1' --`: "Wrong username or password" |
| External forms changing private data (CSRF) | Per-session token on every POST, `SameSite=Lax` cookie | A form on another site posting to `/profile/account` gets 403 |

Extra: rate limits on login, sign-up, reset, uploads and comments; no account enumeration on login, sign-up or reset; sessions stored hashed and rotated on login, logout and password change; `Cache-Control: no-store` on pages.

## User features

| Subject point | How to show it |
|---|---|
| Sign up with email, username, password of minimum complexity | `/signup`. Password: 8+ chars with upper, lower and digit |
| Confirm the account with a unique link by email | Mailpit → "Confirm your Camagru account" → link. Reusing the link fails. Logging in before confirming sends a fresh link |
| Log in with username and password | `/login` |
| Password reset email | `/forgot-password` → Mailpit → link valid 1 h, single use. Logs out every device |
| Log out in one click on any page | "Log out" in the header |
| Change username, email, password | `/profile` (click your name in the header). Email changes only after confirming the new address; password needs the current one |

## Gallery

| Subject point | How to show it |
|---|---|
| Public, all users' pictures, newest first | `/` while logged out |
| Only logged-in users can like and comment | Logged out: counts only, "Log in to comment". Logged in: like button and comment form |
| Email the author on a new comment, on by default, can be turned off | Comment as user B on user A's picture → Mailpit. Untick the option in A's profile → no more emails |
| Paginated, at least 5 per page | 6 per page, "Older →" / "← Newer" |

## Editing

| Subject point | How to show it |
|---|---|
| Logged-in users only, polite rejection otherwise | `/editor` logged out → login page with "Please log in to use this page." |
| Main section: webcam preview, overlay list, capture button | `/editor` |
| Side section: thumbnails of previous pictures | Right column (below on mobile) |
| Capture button inactive until an overlay is selected | Button is disabled until you click an overlay |
| Final image is made on the server | The browser sends only the raw 640×480 photo and the overlay id (`POST /api/images`, see the Network tab). The merge is in `app/src/controllers/editor.js` + `app/src/core/png.js` |
| Upload instead of webcam | "Upload an image instead" |
| Delete only your own pictures | Delete button in your thumbnails (asks once more). Deleting someone else's id via the API returns 404 |

## Bonus features

| Bonus | How to show it | Code |
|---|---|---|
| AJAX exchanges | Like or comment in the gallery: the page doesn't reload (Network tab shows a JSON call). Pictures in the editor save and delete without reloads too. With JavaScript off, the same forms still work with normal page loads | `app/public/js/gallery.js`, JSON branches in `app/src/controllers/gallery.js` |
| Live preview on the webcam | Pick an overlay in the editor: it appears on top of the live video. The final merge still happens on the server | `app/public/js/editor.js` |
| Infinite pagination | Scroll down the gallery: the next pages load automatically from `/api/gallery?page=N`. The numbered links stay for browsers without JavaScript | `app/public/js/gallery.js` |
| Share on social networks | Picture page: X, Facebook, Reddit and WhatsApp links, "Copy link", and the native share sheet on phones. Open Graph and Twitter card tags give a picture preview | `shareLinks()` in `app/src/views/gallery.js` |
| Animated GIF | Editor → pick an overlay → "Record GIF": 12 webcam frames are sent as PNGs, and the server merges the overlay into each one and encodes the GIF with our own encoder (palette, dithering, LZW) | `app/src/core/gif.js`, `createGif()` in `app/src/controllers/editor.js` |

## Tests

```sh
cd app && node --test     # router, templates, parsers, validators, scrypt, PNG codec, GIF encoder
```
