# CampusFind deployment runbook

This project is deployed as a Vercel React/Vite frontend, a Render Express API,
and MongoDB Atlas. Keep all credentials in provider environment-variable stores;
never commit `.env` files or paste secrets into chat.

## GitHub

Create the repository `KAVIIN2008/campusfound1` as an empty repository, then
from the extracted `CampusFind` project root:

```powershell
git init
git branch -M main
git add .
git status --short
git commit -m "chore: publish CampusFind Phase 7"
git remote add origin https://github.com/KAVIIN2008/campusfound1.git
git push -u origin main
```

Review `git status --short` before committing. The root `.gitignore` ignores all
`.env` files and `node_modules` directories. Do not add runtime secrets.

## Render API service

Create a free Node web service from `KAVIIN2008/campusfound1`, branch `main`.
Build command:

```sh
npm ci --prefix server
```

Start command:

```sh
npm --prefix server start
```

Use the Singapore region where available. Configure these environment variables
in the Render dashboard:

- `NODE_ENV=production`
- `CLIENT_URL=https://<your-vercel-domain>`
- `MONGODB_URI=<Atlas connection string for database campusfind1>`
- `JWT_SECRET=<random secret of at least 32 characters>`
- `JWT_EXPIRES_IN=1h`
- `CAMPUS_EMAIL_DOMAINS=<approved campus domains, comma separated>` (optional)

Render supplies `PORT` automatically. Do not use the temporary MongoDB memory
server script in production.

## Vercel frontend

Import `KAVIIN2008/campusfound1` as a Vercel project and set the root directory
to `client`. Framework: Vite. Build command: `npm run build`; output directory:
`dist`.

After Vercel creates the project, update `client/vercel.json` so the `/api/:path*`
rewrite points to the new Render service URL (not the old Lost-And-Found service).

## Post-deployment checks

1. `GET https://<render-service>/api/health` returns HTTP 200.
2. Vercel `/api/health` reaches the new Render API through the rewrite.
3. Inspect security headers and CSP on the Vercel frontend.
4. Register with an allowed email address and confirm a session is issued immediately.
5. Verify login, report creation, photo upload, claims, logout, and account suspension behavior.
6. Confirm no `.env`, API keys, MongoDB URI, JWT secret, or obsolete webhook secret exists
   in the GitHub repository or build artifacts.

## Google Sign-In on staging

1. In Google Cloud Console, configure Google Auth Platform's branding, audience, and Web application OAuth client. While the consent screen is in testing, add the staging test users.
2. Add the exact authorized redirect URI for the frontend serving the same-origin API proxy, for example `https://staging.example.edu/api/auth/google/callback`. For local Vite with its default host, add `http://localhost:5173/api/auth/google/callback` separately. Match the exact host. This flow uses a server callback and requires no browser Google SDK.
3. In the staging Render service, set `CLIENT_URL` to that frontend origin and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as backend-only values. Leave both unset to keep the entry point hidden. Production requires HTTPS. Keep the existing random `JWT_SECRET`.
4. On Vercel, point the staging `/api/*` rewrite to the staging Render service and verify the callback and both response cookies through that proxy. The checked-in rewrite currently targets the existing backend and needs a staging equivalent before real testing. Do not log callback query strings.
5. Verify the unique sparse `googleSubject` index on the MongoDB users collection before enabling credentials. Existing password users have no subject and require no data rewrite. If automatic index creation is disabled, create this index in staging using the project's normal index-management process.
6. Test a new Google student, returning Google student, denied or cancelled consent, suspended account, and a collision with an existing password account. Google Workspace sign-in checks the hosted domain when campus domains are configured. A Google identity matching a password account by email cannot sign in as that account. Google credential exchange uses state, nonce, and S256 PKCE.
7. To test deletion, open a Google account's settings, verify with the same Google account, return within three minutes, and confirm the deletion. A fresh provider response is required, and Google may use an active provider session. The deletion itself is an authenticated CSRF-protected request. Test an alternate Google account and an expired grant before enabling.

Rollback by removing both Google variables and restarting the same build to disable new Google sign-ins. Existing signed-in Google users retain their CampusFind session until expiry or logout, while new Google verification becomes unavailable. Keep the Google-compatible schema and index while Google-only accounts exist. Keep OAuth credentials and provider sessions separate between staging and production.

## Found photo staging verification

Set `ITEM_VISION_API_KEY` on the staging backend to enable external analysis. Set a project spending limit and use a photo containing no personal information for provider checks. Verify declined consent, success, provider error, preservation of manual edits, and a single upload after explicit review. Test camera and JPEG fallback on desktop and physical mobile over HTTPS. The upload and analysis routes both strip metadata from newly processed photos. Legacy uploads are unchanged.
