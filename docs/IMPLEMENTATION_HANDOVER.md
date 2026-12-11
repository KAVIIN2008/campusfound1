# Voice assistant handover

| Status | Area |
| --- | --- |
| IMPLEMENTED | Site-wide assistant UI, push-to-talk, interim transcript, text fallback, synthesis and interruption |
| IMPLEMENTED | Local navigation, lost/found listings, visible results, report drafts, claim proof and confirmations, confirmed logout |
| IMPLEMENTED | Optional authenticated Gemini interpretation for fixed-vocabulary navigation and listing commands, privacy filter and quota fallback |
| IMPLEMENTED | Windows setup, owner manual verification, staging preparation and rollback documentation |
| PARTIAL | Context uses page and form state. Open-ended conversational extraction, arbitrary dates, auto-composed multi-action plans and localized replies are outside current coverage. |
| PARTIAL | Event-driven orb reacts to recognition and assistant phases. It does not measure the audio amplitude. |
| NOT IMPLEMENTED | Gemini Live, hands-free capture, wake word, automated camera controls, account mutations other than confirmed logout, claim decisions, and semantic date or multi-field search |
| NOT TESTED | Browser behavior, credentials, tests, build, lint, audits, security scans and deployments |

See [command inventory](VOICE_COMMANDS.md), [architecture](VOICE_ASSISTANT_ARCHITECTURE.md), [security](AI_SECURITY.md), [Windows and verification](MANUAL_TESTING_GUIDE.md) and [staging](DEPLOYMENT_GUIDE.md). The repository's existing scripts and workflow remain configured. The draft handover commit includes a GitHub CI skip marker so the owner controls the first verification run. Use the local commands above or push a later commit without the marker when ready for CI.
