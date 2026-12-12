# SSRMIS frontend (React + Vite + Tailwind)

The user interface of the Student Service Request Management Information System.
It stores **no application data in the browser**: everything is loaded from, and saved to, the backend API
(`../backend`), which keeps it in PostgreSQL. The login session is an HTTP-only cookie managed by the server.

## Folder map
```
src/
  main.jsx, App.jsx        start-up, tabs per role, session restore, toast messages
  constants.js             status names/labels/colours, upload limits
  api/                     THE ONLY code that talks to the backend
    client.js              fetch wrapper: cookie, CSRF token, error handling, session-expiry detection
    authApi.js  requestApi.js (student+staff)  catalogApi.js  adminApi.js
  context/AuthContext.jsx  who is logged in (restored from the cookie on page load)
  hooks/useAsync.js        "load data + loading/error state" helper, and a debounce helper
  components/              Login, VerifyEmail, Student (list+new request), Queue (staff),
                           RequestDetail, Admin (dashboard, all requests, users, departments, services, audit)
  utils/                   validators (instant form feedback), formatting
  ui.jsx                   Badge, Card, Button, Field + Loading/Error/Pager
tests/
  unit/                    fast tests with a scripted server (no database needed)
  e2e/                     real React app -> real backend -> real PostgreSQL
```

## Run it (backend must be running, see ../backend)
```
npm install
npm run dev            # http://localhost:5173 ; Vite forwards /api to http://localhost:5000
```
Change the backend address only if needed: copy `.env.example` to `.env.local`.

## Tests
```
npm test               # 61 unit/component tests, no database needed
npm run test:e2e       # 13 end-to-end tests; needs PostgreSQL, a *_test database and `npm install` in ../backend
npm run build          # production build into dist/
```
The e2e tests wipe and rebuild the database named in `E2E_DATABASE_URL`
(default `postgresql://ssrmis:ssrmis_dev_pw@localhost:5432/ssrmis_test`). The name must end in `_test`.

## Important ideas
* The browser calls `/api/...` on the **same address as the page**. Vite forwards it while developing; in
  production a hosting rewrite will. Same address = first-party cookie, no CORS trouble.
* Hiding a button is **not** security. Buttons appear only when the server says the action is allowed
  (the `actions` object in each request), and the server checks every action again.
