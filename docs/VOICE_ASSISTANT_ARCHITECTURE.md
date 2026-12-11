# Voice assistant architecture

One assistant lives within the existing router and auth provider. A modal can host the same controls inside its focus trap. The recognition session starts only from a user gesture, uses one browser recognition session per command and asks the browser to finish after 15 seconds and releases recognition on close, route change or when the tab becomes hidden. Synthesis interrupts before another capture starts. Interim text and speech events drive the visual status.

The local command parser and scoped handlers cover navigation, public listings, existing report forms, found-item claims and confirmed logout. Page handlers reuse the loaded result list and its filters. Form handlers edit React state and use the existing save path. Report review identifies the first missing required input. Commands involving photos, account changes or claim decisions still use their existing manual UI. The assistant does not interpret arbitrary DOM or execute external instructions.

Optional Gemini interprets controlled vocabulary on the server and emits one allowlisted function call. A separate local dispatcher validates the permitted result and handles execution. Gemini receives a public page category and language code alongside the validated command. There is no Google-side conversation state. Local state includes a bounded response list, current page and form scope, one pending cross-route request and one confirmation. Logout clears the assistant session.

Node's built-in fetch calls Google's supported REST endpoint. The feature adds zero npm dependencies and incorporates no third-party repository code, so no additional license notices or lockfile changes are required. Browser Web Speech APIs and the existing React, Express and Zod dependencies supply the core features. Google Live and offline model runtimes were deferred because they would expand audio processing, infrastructure and privacy scope. The standard voice path does not require Google credentials.

- [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling)
- [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
