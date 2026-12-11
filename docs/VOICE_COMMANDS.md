# CampusFind voice commands

Open the microphone icon, then choose **Start microphone** and say **“Wake up Gaira”**, or type in the panel. Say one command after Gaira wakes, or include it in the same phrase, such as **“Wake up Gaira, open found items.”** Start the microphone again for the next command. Gaira ignores speech without the wake phrase during the first capture. Typed commands work directly. English (India), Tamil (India) and Tanglish recognition are selectable. Speak a single command, pause briefly, or select **Finish listening** when done. The captured words stay visible. If the browser offers a recognizable alternate navigation command, review the suggestion and select **Send**. The exact commands below work without Gemini.

| Task | Examples | Result |
| --- | --- | --- |
| Navigate | Open home, open lost items, open found items, open matched items | Open the corresponding view |
| Account | Open profile, open my reports, open my claims, open claimed items | Open the existing protected route, or sign in first |
| Search | Search found wallet, search for a blue bottle, enoda wallet ah search pannu | Filter the current listing, or open the requested listing |
| Browse | Clear filters, show latest reports, next page, previous page, search again | Use the listing's existing filtering and pagination |
| Result | Open the second result, read this description, close item | Use the currently displayed result list or open item |
| Draft | Report a lost item, report a found wallet | Open the existing signed-in report form and prefill the optional title |
| Update | Set name to Blue bottle, set category to Accessories, set location to Library | Update existing fields in the open report |
| Date and corrections | Set date to 2026-12-10T14:30, remove the previous location, undo | Update the local draft |
| Review | Review report, review claim | Show the draft and identify missing information |
| Save | Submit report, submit claim | Review and select the action-specific Confirm button |
| Claim proof | Set proof to a detailed description | Enter proof in an eligible found-item detail dialog |
| Interface | Scroll down, go back, go forward, stop speaking, cancel, log me out | Use the corresponding control. Logout needs confirmation. |
| Tamil | தொலைந்த பொருட்கள், கிடைத்த பொருட்கள் | Open the lost or found listing |
| Tanglish | lost items kaatu, found items kaatu | Open the lost or found listing |

Attach the JPEG manually and review any capture time or location read from its metadata. Email sharing on a claim is a manual checkbox. Use synthetic data in staging.

Optional Gemini covers nonstandard phrasing for read-only navigation and listing commands made entirely from recognized command words, for example “Could you take me to the page with my reports?” The command language selector influences recognition and synthesis. Responses and command help are presently in English. Tamil and Tanglish support is limited to the listed aliases and browser transcription.
