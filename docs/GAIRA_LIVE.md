# Gaira Live local preview

Gaira Live adds a LiveKit Node worker and a Google Gemini Live model alongside CampusFind. The React panel stays in the website. The Express API issues a short-lived room token to a signed-in user after CSRF validation. The browser accepts a fixed set of requests from the agent in that room. Requests target existing CampusFind page handlers.

## What to try

Search public lost/found listings, read current result names, open results, navigate to signed-in pages or fill an unsaved report across several spoken turns. Open a found item to begin a claim manually. The live model cannot authenticate, request credentials, submit reports or claims, share ownership proof, change account settings or approve claims. Use the existing website controls for those actions.

The browser requests echo cancellation and noise suppression with automatic gain control off. The browser console logs the settings the microphone track reports. Support varies by browser and device. These settings can reduce echo and background noise. Nearby voices can still be captured because there is no speaker verification. Use a close microphone. LiveKit and Google receive audio during an active conversation, which is limited to five minutes. Use synthetic data during evaluation. Confirm available provider quotas and costs for your account.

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

In the server environment set `GAIRA_LIVE_ENABLED=true`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `GOOGLE_API_KEY`. Use a LiveKit Build project WebSocket URL and a Gemini API key from an unbilled Google AI Studio project. The worker uses the Gemini Developer API. Optional `GAIRA_LIVE_MODEL` overrides the installed plugin default (`gemini-2.5-flash-native-audio-preview-12-2025` with Google plugin 1.12.0). Use a model available to your Free-tier project. The worker reports the model source and errors without switching tiers. Never place the provider secrets in the client environment.

Check the listeners before starting the three commands. The process paths below distinguish a Node process launched from the older ZIP from one launched from CampusFind-Gaira when the command line contains a checkout path.

```powershell
Set-Location "$env:USERPROFILE\Downloads\CampusFind-Gaira"
git status --short --branch
git log -1 --oneline
git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}'
Get-NetTCPConnection -State Listen -LocalPort 5000,5173 -ErrorAction SilentlyContinue |
  ForEach-Object {
    $listener = $_
    Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)" |
      Select-Object @{n='Port';e={$listener.LocalPort}}, ProcessId, Name,
        @{n='Checkout';e={
          if ($_.CommandLine -like '*CampusFind-Gaira*') { 'CampusFind-Gaira' }
          elseif ($_.CommandLine -like '*Lost-And-Found-main*') { 'Older ZIP checkout' }
          else { 'Unknown from command line' }
        }}
  }
```

If an older CampusFind terminal owns a port, stop that server with Ctrl+C in its own terminal. Leave unrelated processes running. Open three terminals for the commands below.

**Window 1** — isolated temporary local database (no Atlas needed). Loading the server env explicitly ensures the test runner sees the LiveKit settings.

```powershell
Set-Location "$env:USERPROFILE\Downloads\CampusFind-Gaira"
node --env-file=server/.env -e "for (const k of ['LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET']) console.log(k, process.env[k] ? 'set' : 'missing'); console.log('API live', process.env.GAIRA_LIVE_ENABLED === 'true' ? 'enabled' : 'disabled')"
if ($LASTEXITCODE -ne 0) { throw 'Could not load server/.env' }
node --env-file=server/.env server/src/scripts/startE2eServer.js
```

**Window 2** — start the worker. The npm script preloads the file-URL workaround for the installed LiveKit job runner.

```powershell
Set-Location "$env:USERPROFILE\Downloads\CampusFind-Gaira"
npm --prefix server run voice -- start
```

**Window 3** — enable the browser preview and start Vite.

```powershell
Set-Location "$env:USERPROFILE\Downloads\CampusFind-Gaira"
$env:VITE_GAIRA_LIVE_ENABLED = 'true'
npm --prefix client run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Check both health responses after starting the servers.

```powershell
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5000/api/health).StatusCode
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/api/health).StatusCode
```

Open http://127.0.0.1:5173 and register or sign in manually. Open Gaira, opt in to **Gaira Live**, click **Start microphone**, and say **“Wake up Gaira.”** After the greeting, say “Search for wallets in found items,” ask “What came up?” and then “Open the first one.” Try “Start a lost report for a black wallet. It was near the library,” and review the displayed draft. Use **Enable Gaira audio** if the browser blocks autoplay. Use **End Live conversation** to release the microphone.

The worker should print `[Gaira Live] Job received.` followed by the room name, microphone subscription, first microphone frame, selected Gemini model and first generated Gemini audio frame. The browser console prints the same room name and the reported capture settings. If the UI shows a failure, copy the status text and the last line beginning with `[Gaira Live]` from the worker. For provider errors the worker line is `[Gaira Live] Gemini failure: <reason>`.

The isolated script grants no production access and its database resets on exit. Live calls require the provider credentials. For a Vercel preview, configure the existing isolated staging API rewrite and allow only your LiveKit project WebSocket origin in the CSP before enabling the client flag. No deployment is performed by these commands.

## Local checks

```powershell
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix server test
npm --prefix server run voice -- --help
```
