# Windows setup and owner verification

**Status: NOT TESTED.** Use Node.js 24 as in CI, Git, and a development MongoDB replica set or Atlas database. Run the following in PowerShell.

```powershell
git clone --branch feature/intelligent-voice-assistant https://github.com/KAVIIN2008/campusfound1.git
Set-Location campusfound1
npm --prefix server ci
npm --prefix client ci
Copy-Item server/.env.example server/.env
notepad server/.env
```

Run the copy command only when creating your first local environment file. In the editor, set the development `MONGODB_URI`, use a fresh random `JWT_SECRET` of at least 32 characters and keep `CLIENT_URL=http://localhost:5173`. Keep your local API on port 5000 for the existing Vite proxy. Use an isolated database because reports use MongoDB transactions.

Optional Gemini setup through [Google AI Studio](https://aistudio.google.com/apikey). Create an API key in an unbilled project, add it to `server/.env` as `GEMINI_API_KEY`, set `AI_ASSISTANT_ENABLED=true` and restart the API. Use the example model if your project lists it. Sign in and turn on optional Gemini in the assistant panel. Never paste a key into the browser or assistant.

From the repository root, start the API and web app in separate PowerShell windows.

```powershell
npm --prefix server run dev
```

```powershell
npm --prefix client run dev
Start-Process http://localhost:5173
```

If Vite selects another port, free port 5173 or update the trusted origin before using protected requests. Open the microphone icon and explicitly select **Start microphone**.

## Manual checklist

| Check | Expected result |
| --- | --- |
| Open, minimize and close, test keyboard and screen reader | Labels are announced, commands are keyboard reachable, reset clears messages |
| Try desktop/mobile and reduced motion | Panel stays usable, existing forms remain reachable, visual motion is reduced |
| Allow, deny and revoke the microphone, then retry in a browser without recognition | Permission is requested on click, capture status is visible, typing stays available |
| Let it listen in silence, stop while speaking, or switch tabs | Capture ends, current speech can be stopped and synthesis does not trigger a new command |
| Try English, Tamil and Tanglish aliases | Actual browser transcription is shown when available, and equivalent typed aliases work |
| Search found and lost items, open result 2, reset filters | Results and detail match the existing listing state |
| Open reports and claims signed out, then sign in | Protected areas behave like manual navigation |
| Edit draft fields, undo, attach a JPEG, review and confirm | Draft matches the existing form, missing or invalid data blocks submission, exactly one confirmed report is shown |
| Start confirmation and manually change a field or replace the image | Stale confirmation cannot save the changed report |
| Wait more than 30 seconds, cancel, or switch routes | Former confirmation cannot execute |
| Enter synthetic ownership proof, check email sharing, confirm a claim | Existing claim API enforces eligibility and the assistant reflects the real outcome |
| Use two staging test accounts | Each account sees only its authorized reports and claims |
| Uncheck Gemini, remove the key, or disconnect the API | Local commands and manual navigation stay available. Provider failures have a controlled fallback. |
| Opt into Gemini, ask “Could you take me to the page with my reports?” | Optional route interpretation works when credentials and quota are available |
| Attempt unsupported commands or text containing arbitrary names | The provider endpoint rejects out-of-vocabulary text and does not propose mutations |
| Send commands rapidly and repeat a confirmation click | One confirmed request executes, and interpretation requests are rate limited |
| Log out by command | Confirmation appears, logout uses existing auth and subsequent assistant context clears |

## Existing scripts

Run from the repository root after installing dependencies. Existing integration tests use a temporary replica set. See [client QA guide](../client/QA-TESTING.md) for the E2E environment.

```powershell
npm --prefix server test
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build
npm --prefix server audit --omit=dev
npm --prefix client audit
Push-Location client
npx playwright install chromium
npm run test:e2e
npm run test:e2e:summary
npm run test:e2e:report
Pop-Location
```

No standalone type-check script or repository performance test is configured. For an owner-run performance check, use browser DevTools on localhost or isolated staging, compare idle time and open panel responsiveness, and observe that no provider requests occur for the listed local commands. Compare network timings for local and optional Gemini commands. Review existing Playwright reports and reproduce regressions manually.

If using Daybreak, open the connected GitHub repository's scan setup and select the feature branch or exact commit where supported. Run the supported defensive scan after you are ready, then review the reported code findings. There is no repository Daybreak CLI script.
