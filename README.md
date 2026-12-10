# Team-6

UWT Autumn 2026 TCSS460 Team-6 Project repository.

## Run locally

From the repository root, install dependencies and start the frontend and authentication API:

```sh
npm install
npm run dev
```

Vite prints the local URL when it is ready. The frontend proxies `/api` requests to the
authentication service on port `3001`.

The authentication service requires Node.js 22.13 or newer. It stores accounts and
sessions in `backend/auth-service/data/mintage.sqlite` by default; set `DB_PATH` to use
a different SQLite file. Passwords are hashed before storage, and the API uses
HTTP-only session cookies.

The current account endpoints are:

- `POST /api/auth/register` - create an account and sign in
- `POST /api/auth/login` - sign in
- `POST /api/auth/logout` - sign out
- `GET /api/auth/me` - get the signed-in user

Transactions and other finance features are not part of this first authentication
backend.

## AI Use and Contributions

The project team defined the initial scope: SQLite-backed account registration
and sign-in first, transaction features later, and a simple local workflow using
`npm install` and `npm run dev`.

GitHub Copilot assisted with drafting and revising the authentication service,
password hashing and session handling, frontend API integration, and setup
documentation. The project team is responsible for understanding, reviewing,
testing, and maintaining the submitted code.
