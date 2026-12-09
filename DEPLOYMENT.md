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
- `VERIFICATION_WEBHOOK_URL=https://<your-vercel-domain>/api/verification-mail`
- `VERIFICATION_WEBHOOK_SECRET=<shared random secret of at least 32 characters>`
- `CAMPUS_EMAIL_DOMAINS=<approved campus domains, comma separated>` (optional)

Render supplies `PORT` automatically. Do not use the temporary MongoDB memory
server script in production.

## Vercel frontend and mail adapter

Import `KAVIIN2008/campusfound1` as a Vercel project and set the root directory
to `client`. Framework: Vite. Build command: `npm run build`; output directory:
`dist`.

The `client/api/verification-mail.js` Vercel function is a small authenticated
adapter between the CampusFind API and Resend. Set these Vercel environment
variables for Production (and Preview only if you intentionally test email in
Preview):

- `RESEND_API_KEY=<Resend API key with sending permission>`
- `RESEND_FROM_EMAIL=CampusFind <verify@your-verified-domain>`
- `VERIFICATION_WEBHOOK_SECRET=<same shared secret configured on Render>`

Configure `VERIFICATION_WEBHOOK_URL` on Render to the Vercel production domain
plus `/api/verification-mail`. The adapter validates the bearer secret and
payload, forwards the message to Resend, and returns success only when Resend
accepts the message.

Verify the sending domain in Resend and publish its requested DNS records before
expecting delivery to arbitrary campus email addresses. Resend's free plan has
monthly and daily quotas; check the current plan page before launch.

After Vercel creates the project, update `client/vercel.json` so the `/api/:path*`
rewrite points to the new Render service URL (not the old Lost-And-Found service).
Keep the Vercel `/api/verification-mail` function available; verify that Vercel
routes the matching function before applying the catch-all API rewrite.

## Post-deployment checks

1. `GET https://<render-service>/api/health` returns HTTP 200.
2. Vercel `/api/health` reaches the new Render API through the rewrite.
3. Inspect security headers and CSP on the Vercel frontend.
4. Register with an approved email address and confirm the Resend message arrives.
5. Verify login, email verification, report creation, photo upload, claims, logout,
   and account suspension behavior.
6. Confirm no `.env`, API keys, MongoDB URI, JWT secret, or webhook secret exists
   in the GitHub repository or build artifacts.
