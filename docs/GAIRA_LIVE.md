# Gaira Live local preview

Gaira Live adds a LiveKit Node worker and a Google Gemini Live model alongside CampusFind. The React panel stays in the website. The Express API issues a short-lived room token to a signed-in user after CSRF validation. The browser accepts a fixed set of requests from the agent in that room. Requests target existing CampusFind page handlers.

## What to try

Search public lost/found listings, read current result names, open results, navigate to signed-in pages or fill an unsaved report across several spoken turns. Open a found item to begin a claim manually. The live model cannot authenticate, request credentials, submit reports or claims, share ownership proof, change account settings or approve claims. Use the existing website controls for those actions.

The browser asks for echo cancellation and noise suppression. This is not enrolled-speaker isolation and will not guarantee rejection of loud nearby voices. Use a close microphone. LiveKit and Google receive audio during an active conversation, which is limited to five minutes. Use synthetic data during evaluation. Confirm available provider quotas and costs for your account.

## Windows PowerShell

Get the branch and install dependencies using Node 24.

```powershell
git clone --branch feature/intelligent-voice-assistant https://github.com/KAVIIN2008/campusfound1.git CampusFind-Gaira
Set-Location CampusFind-Gaira
npm --prefix server ci
npm --prefix client ci
if (-not (Test-Path .\server\.env)) { Copy-Item .\server\.env.example .\server\.env }
notepad .\server\.env
```

In the server environment set `GAIRA_LIVE_ENABLED=true`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `GOOGLE_API_KEY`. Use a LiveKit project WebSocket URL and an eligible Gemini API key from Google AI Studio. Optional `GAIRA_LIVE_MODEL` overrides the Google plugin default. Never place the provider secrets in the client environment.

Open three terminal windows in the repository folder.

**Window 1** — isolated temporary local database (no Atlas needed). Loading the server env explicitly ensures the test runner sees the LiveKit settings.

```powershell
node --env-file=server/.env server/src/scripts/startE2eServer.js
```

**Window 2** — start the worker. It reads `server/.env` when run via the npm prefix.

```powershell
npm --prefix server run voice -- start
```

**Window 3** — enable the browser preview and start Vite.

```powershell
$env:VITE_GAIRA_LIVE_ENABLED = 'true'
npm --prefix client run dev
```

Open http://127.0.0.1:5173 and register or sign in manually. Open Gaira, opt in to **Gaira Live**, click **Start microphone**, and say **“Wake up Gaira.”** After the session connects, say “Search for wallets in found items,” ask “What came up?” and then “Open the first one.” Try “Start a lost report for a black wallet. It was near the library,” and review the displayed draft. Use **Enable Gaira audio** if the browser blocks autoplay. Use **End Live conversation** to release the microphone.

The isolated script grants no production access and its database resets on exit. Live calls require the provider credentials. For a Vercel preview, configure the existing isolated staging API rewrite and allow only your LiveKit project WebSocket origin in the CSP before enabling the client flag. No deployment is performed by these commands.

## Local checks

```powershell
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix server test
npm --prefix server run voice -- --help
```
