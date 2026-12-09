# CampusFind

CampusFind is a React/Vite campus lost-and-found application with an Express and MongoDB authentication API.

## Requirements

- Node.js 20.19+ (Node.js 24 LTS is supported)
- MongoDB 7.0+ replica set or a MongoDB Atlas connection string

## Configure MongoDB and the API

From the repository root:

```sh
cd server
npm install
cp .env.example .env
```

Edit `server/.env` and set `MONGODB_URI` to your local or Atlas database URI. Replace `JWT_SECRET` with a random value of at least 32 characters. Keep `.env` private; it is ignored by Git.

For local MongoDB, start it with replica set name `rs0` and initialize it
once with `mongosh --eval "rs.initiate()"`. The example URI selects that set.
On Atlas use the connection string for your cluster.

Start the API:

```sh
npm run dev
```

The API listens on `http://localhost:5000`. `GET /api/health` checks server availability; MongoDB connection is required before startup completes.

## Configure and run the frontend

In another terminal:

```sh
cd client
npm install
npm run dev
```

Vite proxies `/api` requests to the local API. The frontend and API origins must match the configured `CLIENT_URL` and `PORT`.

## Authentication configuration

Environment values are documented in `server/.env.example`:

- `NODE_ENV`
- `PORT`
- `CLIENT_URL`
- `MONGODB_URI`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`

Public registration accepts `STUDENT` and `FACULTY`; the server rejects `ADMIN`. To provision an administrator, use the controlled `npm run create-admin` script from `server/` with `ADMIN_FULL_NAME`, `ADMIN_EMAIL`, and a 12-character-minimum `ADMIN_PASSWORD` supplied through a secure environment manager. No public admin-registration endpoint exists.

Sessions use a JWT in a `HttpOnly`, `SameSite=Lax` cookie, marked `Secure` in production. The browser does not store the auth token in localStorage. Mutating auth requests use a separate CSRF cookie/header and an origin check. Logout clears the browser cookies and revokes all sessions for that account. Sessions expire after one hour by default. Users sign in again when a session expires. This avoids extending the lifetime with a long-lived refresh credential.

## API endpoints

- `GET /api/auth/csrf` — issue a CSRF token for a browser session
- `POST /api/auth/register` — create a Student or Faculty account
- `POST /api/auth/login` — authenticate and set the session cookie
- `GET /api/auth/me` — return the authenticated profile, including role
- `POST /api/auth/logout` — clear this browser's session cookies

Auth responses use `{ success, message, data }`; errors use `{ success, message, errors? }`. The session token is delivered only as an HttpOnly cookie.

## Tests and checks

```sh
npm --prefix server test
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build
```

The backend tests use a temporary replica set from `mongodb-memory-server` and do not require a separate MongoDB instance.


### Abuse controls and public search

Run one API process on one Render instance. The rate counters live in that process. Photo quotas are serialized with MongoDB transactions. Counters reset on restart and are
independent across replicas. Use shared rate storage before scaling. Verify the effective client IP through
both the Vercel rewrite and direct Render path before enabling production
traffic. Production trusts one proxy hop.

Each account can store up to 100 photos, with up to five unattached at a time.
Unused photos retain their existing TTL. Signup and CSRF limit by IP, login
limits by IP and normalized email plus IP, and photo requests limit by user.
On a shared campus network, IP limits can affect multiple people.

Public search uses indexed word and phrase matching. Partial words may no
longer match. Pagination stops after page 100. Ensure Atlas builds the new
compound text index before routing search traffic to this release.

### Email verification and moderation

Registration returns a verification step. Users enter the emailed code and
their password before a session cookie is issued. Codes are single-use and
expire after 30 minutes. An unverified user can sign in with their password
to request a fresh code. Existing general accounts verify at their next
sign-in. Existing administrator accounts are trusted as provisioned operators.

Set `CAMPUS_EMAIL_DOMAINS` to a comma-separated list of exact approved domains.
In development, verification codes are printed to the API console. On Render
set `VERIFICATION_WEBHOOK_URL` to an HTTPS email adapter and
`VERIFICATION_WEBHOOK_SECRET` to a private secret of at least 32 characters.
The adapter receives a JSON POST with `email` and `code` and the secret as a
bearer credential. It must deliver the code to the given address and return
2xx only on successful acceptance. Configure the adapter before deploying.

Faculty is self-reported and grants no special access. Claimants' roles are
hidden from report owners. Administrators can review recent flags with
`GET /api/admin/flags`, change report visibility with
`PATCH /api/admin/reports/:id` and `{ "hidden": true }`, and change member
suspension with `PATCH /api/admin/users/:id` and `{ "suspended": true }`.
Both PATCH requests require the existing CSRF header and allowed Origin.
Suspending an account revokes its existing sessions. After reinstatement, the member signs in again. Hiding a report preserves the owner's
record and removes it and its photo from public access. Previously cached
photo responses can persist until their original cache lifetime expires.

### Claim verification and handoff

A found-item claim requires a private proof message of 10–600 characters.
The finder can ask one question and the claimant can answer from **Claimed
items**. Approval waits for an answer when a question has been asked.
Found descriptions are private during review. Public found-item search
matches public names and locations. Keep distinguishing details out of
public names, locations and photos.

Both contact checkboxes are optional. After approval, the finder can see the
claimant's account email only if the claimant opted in. The approved claimant
can see the finder's account email only if the finder opted in at approval.
Older claims remain readable and retain their original lack of contact consent.
Deploy the frontend and API together because claim submission now requires proof.

### Account deletion and report retention

The report owner can delete a report permanently through Account or My Reports.
The API removes the report, its attached photo, and its moderation flags in
one transaction. An older photo shared by another report is retained until its
last reference is removed.

General accounts can be deleted from Account after confirming the password.
The transaction removes the account, its reports and photos, its claims on
other reports, and its moderation flags. Other owners' approved reports stay
closed but lose the reference to the deleted claimant. Admin removal remains
an operator task. Active sessions stop working after deletion.

Reports in `RETURNED`, `HANDED_OVER`, or `CLAIMED` become eligible for deletion
after 90 days without a report update. Open reports are excluded. From
`server/`, preview counts with `npm run retention:reports`. Run
`npm run retention:reports -- --apply` to purge up to 100 eligible reports with
their photos and flags. Configure a daily job with the server environment to
apply the policy. This patch does not enable a live scheduler. Backups follow
the separate Atlas backup retention policy.

### Deployment hardening

The frontend sets security headers in `client/vercel.json`. Its policy permits
same-origin scripts, API requests and report images, Google Fonts, Photon
reverse geocoding, and local image previews. Inline styles are allowed for
React transitions and CSS variables. HEIC and HEIF uploads show instructions
to export a JPEG.

Registration intentionally returns a duplicate-email conflict to help existing
users recover the correct account. This reveals account existence through
signup, which remains rate-limited. New member and admin passwords are capped
at bcrypt's 72 UTF-8 bytes. Existing credentials remain compatible with their
previous bcrypt behavior.

Deploy the frontend and API together. Existing sessions issued before the
session-version change require a new sign-in. Staging should verify logout,
suspension, Google Fonts, Photon, and photo loading through the Vercel rewrite.

CI prefetches and caches MongoDB 7.0.24 before running tests, with runtime
downloads disabled in the test steps. For an offline test run, set
`MONGOMS_SYSTEM_BINARY` to a compatible local `mongod` executable and set
`MONGOMS_RUNTIME_DOWNLOAD=false` before running the suite.

### Windows setup and full verification

From the extracted CampusFind folder in PowerShell:

```powershell
npm --prefix server ci
npm --prefix client ci
npm --prefix server audit --omit=dev
npm --prefix server test
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build

Push-Location client
npx playwright install chromium
npx playwright test --config=playwright.qa.config.js
Pop-Location
```

To run the app, start a local MongoDB replica set or use a development Atlas
database. Copy `server/.env.example` to `server/.env` if it does not exist,
then set `MONGODB_URI` and `JWT_SECRET`. Start the API in one terminal with
`npm --prefix server run dev` and the frontend in another with
`npm --prefix client run dev`. In local development, read the verification
code in the API terminal. Staging and production require the mail adapter,
the approved frontend origins, and the production database connection.
