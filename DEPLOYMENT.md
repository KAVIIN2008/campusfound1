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
