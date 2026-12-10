# 3D Character Controller Integration (Experimental)

This is an opt-in 3D playground for CampusFind. It runs at `/campus-world` and does not replace
the existing landing, lost, found, matching, authentication, or account routes.

## Branch and deployment boundary

- All work is kept on `feature/3d-character-controller`.
- Do not merge into `main` until the repository owner explicitly approves.
- Do not deploy this experiment to production.
- The 3D scene is lazy-loaded through React Router so ordinary CampusFind routes do not
  download the Three.js/Rapier scene chunks.
- The original CampusFind Vite + React 19 application shell and React Router setup remain in place.

## Controller source

- Upstream: https://github.com/3merillon/React-Three-Fiber-Character-Controller
- Imported from upstream revision: `9f93a8d0c9e8a072b7574fcaee8f37453020fc37`
- Upstream code licence: MIT. The upstream notice is preserved in
  `docs/3D_CHARACTER_CONTROLLER_UPSTREAM_LICENSE.md`.
- Reused modules include the Rapier character controller, camera orbit logic, keyboard input,
  device detection and mobile movement context.
- The upstream infinite terrain and post-processing code remains available under
  `client/src/features/character-controller/upstream`, but the CampusFind preview uses a
  bounded courtyard to keep the proof-of-concept lightweight and easier to navigate.

## Female avatar asset

- Model: Human Female A, from the Animated Characters Retro collection.
- Source: https://models.codelove.in/models/animated-characters-retro-human-female-a/
- Direct model: https://models.codelove.in/library/animated-characters-retro/human-female-a.glb
- Format: GLB, 1,604 triangles, rigged skeleton.
- Licence: CC0 1.0 according to the model publisher; the publisher states the GLB has embedded
  licence information and is free for personal and commercial use.
- The model is loaded from the publisher's host so this branch does not redistribute the GLB.
  If this model-host dependency is unsuitable, copy an independently verified CC0 model into
  `client/public/models` and update `FEMALE_AVATAR_URL`.
- The individual GLB is described as compatible with ten ready-made animations; the separate
  complete pack includes model + ten animation files. The current integration plays embedded
  clips if present and uses a subtle procedural idle/movement bob otherwise. It does not claim
  to include the complete animation pack.

## How to try it

1. Start the local Express API and Vite client as described in the root README.
2. Open `http://localhost:5173/campus-world`, or click the 3D preview link on the landing page.
3. Use WASD / arrow keys to move, Space to jump, Shift to sprint, right mouse drag to orbit,
   and the wheel to zoom.
4. Walk near a portal and press E, or click the portal, to open the Lost, Found, Matched or
   My Reports route. Protected routes still use the normal authentication guard.
5. On touch devices, use the directional pad and Jump button.

## Important limitations to assess

- The scene is a separate page, not yet a persistent world shared across all standard routes.
  Navigating through a portal currently leaves the 3D page and opens the existing React route.
- The avatar GLB is loaded from an external HTTPS host. The host must remain available and allow
  cross-origin GLB requests. A procedural fallback is shown if the model request fails.
- The current 3D scene uses simple portal landmarks and a bounded physics floor, not the upstream
  infinite procedural terrain.
- The avatar model is low-poly and its separate animation pack is not bundled. The current
  page is intended to evaluate movement, route interaction, loading and performance before
  investing in a custom final female avatar and production-grade animation.
- A controller prototype is not a production-certified game system. Check keyboard focus,
  touch input, WebGL fallback, reduced motion, mobile thermals and frame rate on target devices.

## Review checklist

- [ ] Client install/lockfile is in sync.
- [ ] Client lint, unit tests and production build pass.
- [ ] Existing Playwright suite passes.
- [ ] Character controller moves, jumps and collides as intended.
- [ ] Orbit camera and zoom behave correctly.
- [ ] Each portal opens the intended CampusFind route.
- [ ] Protected routes continue to require login.
- [ ] Female GLB loads over HTTPS; fallback works when loading is blocked.
- [ ] Mobile movement buttons work on a physical device.
- [ ] 3D module does not load on ordinary CampusFind routes.
- [ ] No merge to `main` or production deployment has occurred.
