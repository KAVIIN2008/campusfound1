# 3D Character Controller Integration (Experimental)

This document tracks an isolated evaluation of the MIT-licensed
[React Three Fiber Character Controller](https://github.com/3merillon/React-Three-Fiber-Character-Controller)
inside CampusFind.

## Safety boundary

- All work is on `feature/3d-character-controller`.
- Do not merge this branch into `main` until the repository owner explicitly approves.
- Do not change production Vercel/Render configuration or deploy this experiment.
- Do not replace CampusFind's existing router, pages, authentication, APIs, or styles.
- Keep the controller isolated and lazy-load the 3D scene so existing routes do not
  download Three.js/Rapier unless the experiment is opened.
- Preserve CampusFind's React 19 + Vite setup; do not replace package files with
  the upstream starter's React 18 + Vite package files.

## Upstream

- Repository: https://github.com/3merillon/React-Three-Fiber-Character-Controller
- Upstream default branch at evaluation: `main`
- Upstream revision: `9f93a8d0c9e8a072b7574fcaee8f37453020fc37`
- Source licence: MIT. Preserve the upstream copyright and licence notice.
- Upstream stack: React 18, TypeScript, React Three Fiber 8, Drei, Rapier,
  Leva, postprocessing, Three.js and Vite.
- The demo includes a procedural infinite world, custom terrain, day/night
  cycle, high-quality shadows and postprocessing. These are not automatically
  required for a CampusFind integration.

## Asset licensing

The upstream repository contains `public/models/character.glb` and
`public/models/character-ultra.glb`. The root MIT licence covers the repository
software, but this evaluation does not assume that it grants all rights to
third-party model/texture assets. Do not ship the sample character or texture
assets in CampusFind until their creator and separate usage licence are verified.
Use a separately licensed character model for the final experience.

## CampusFind constraints

CampusFind currently uses Vite + React 19 + JavaScript + React Router 7.
The experimental integration should:
- add a separate opt-in route for the playground;
- keep the existing lost/found/authentication pages unchanged;
- isolate the Canvas and physics world in feature-specific components;
- use lazy imports and Suspense;
- provide a reduced-motion / low-performance fallback and a way to exit the scene;
- never intercept navigation or keyboard input while the user is interacting with
  forms, links, dialogs, or other standard page controls.

## Review checklist before approval

- [ ] Dependencies are compatible with React 19 and the current Vite toolchain.
- [ ] Build and lint pass.
- [ ] Existing unit and e2e tests pass.
- [ ] Experimental scene loads only on its route.
- [ ] Desktop controls, camera, collision and respawn behaviour are checked.
- [ ] Mobile layout and touch controls are checked on a real device.
- [ ] Reduced-motion and WebGL-unavailable fallbacks work.
- [ ] Keyboard focus and screen-reader navigation remain usable.
- [ ] The character model and any included textures have explicit compatible licences.
- [ ] No production deployment or merge to `main` has occurred.
