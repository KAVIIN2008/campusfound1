# CampusFind

CampusFind is a responsive campus lost-and-found landing page built with React, Vite, and React Router.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. To create and check the production build, run:

```sh
npm run build
npm run lint
npm test
```

The authentication UI uses the Express API proxied at `/api` during development. The `/lost` and `/found` routes retain their existing listing and report flows.
