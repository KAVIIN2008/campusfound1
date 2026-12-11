# Owner-run staging deployment

Use a separate Render service, a separate Vercel project and a separate Atlas database with a scoped database user. The feature branch disables automatic Vercel Git deployments. Existing frontend configuration contains a production API rewrite, so update the rewrite to the isolated Render URL in your staging deployment copy before deploying anything.

1. Create the staging Atlas database, allow staging API connectivity, and keep the URI in the Render secret store.
2. In Render, select the feature branch with auto-deploy disabled. Set the service build command to `npm ci --prefix server` and start command to `npm --prefix server start`. Use Node 24. Set `NODE_ENV=production`, `CLIENT_URL=https://<staging-vercel-host>`, the staging `MONGODB_URI`, a fresh `JWT_SECRET`, and optional campus email domains. Leave `AI_ASSISTANT_ENABLED=false` until you choose to enable Gemini in staging.
3. Deploy Render manually from its dashboard once approved. Use the resulting staging URL as the sole destination for the `/api/:path*` rewrite in the staging frontend copy. Keep the SPA rewrite and security headers.
4. Create/link a dedicated Vercel Vite project from `client` with build `npm run build` and output `dist`. For a manually linked staging project with a verified staging rewrite, run the preview command below. Use an exact, stable staging URL as `CLIENT_URL`, or add the exact preview origins to `CLIENT_URLS`.
5. Verify HTTPS, that `/api/health` through Vercel reaches the staging Render service and that only approved origins pass. Same-origin proxying is required for the existing `SameSite=Lax`, secure session cookie scoped to `/api`. Confirm microphone permissions are allowed for the HTTPS origin and the user's browser setting.
6. Optionally set the frontend build variable `VITE_VOICE_ASSISTANT_ENABLED=false` to hide the assistant, or set the backend `AI_ASSISTANT_ENABLED=true` with a free-tier key to permit optional interpretation. A frontend flag change requires rebuilding the preview.

```powershell
Set-Location client
npx vercel login
npx vercel link
npx vercel
```

Choose the isolated staging project when linking. Use the staging runbook and owner checklist before marking the draft PR ready. To roll back, disable Gemini on staging, promote or redeploy a previously verified staging frontend and backend revision, or rebuild the staging frontend with the assistant flag disabled. Review and merge the PR through GitHub only after your manual checks and required branch checks pass.

[Vercel Git deployment configuration](https://vercel.com/docs/project-configuration/git-configuration)
