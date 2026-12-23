# Forward

Forward is an online-first personal habit tracker. SvelteKit serves the mobile-first Today, Habits, and Settings shell. The same-origin Express API handles registration, sign-in, and account-scoped habit reads from PostgreSQL.

## Run locally

Use Node.js 22.17+ on the 22.x line or Node.js 24+, and a local Docker engine.

```powershell
npm ci
Copy-Item .env.example .env
docker compose up -d --wait postgres
npm run db:migrate
npm run dev
```

Open `http://localhost:5173` and create an account at `/register`. The Compose database and its credentials are for local development. Operators can still provision an account with `npm run account:create -- you@example.com Asia/Dhaka`; that command asks for the password twice without echoing it.

## Code layout

- `apps/api` owns Express, authentication, PostgreSQL migrations, and API tests. `src/routes` wires endpoints to `controllers` for HTTP handling and `services` for application and database operations. `src/middleware` handles shared request checks and errors, `src/schemas` validates request input, and `src/db` configures Prisma Client. The schema and SQL migrations live in `apps/api/prisma`.
- `apps/web` owns SvelteKit and the PWA. Today, Habits, and Settings share the sign-in layout in `apps/web/src/routes/(app)`.
- The root lockfile covers both npm workspaces. `npm run dev` and `npm start` serve both apps on one origin. To build them individually, use `npm run build --workspace @forward/api` or `npm run build --workspace @forward/web`.
- At runtime, `scripts/serve.ts` mounts the Express API before the web handler. Development uses SvelteKit's Vite middleware; production uses its Node handler. The browser and API therefore share `APP_ORIGIN` rather than requiring separate origins or CORS configuration.

## Database migrations

- Use `npm run db:migrate` to apply committed migrations. After editing the Prisma schema, use `npm run db:migrate:dev -- --name <change>` against your development database, then `npm run db:generate` to refresh the generated client. Installation and the API build also generate the client.
- To adopt an existing database whose schema matches `0_init`, back it up, point `DATABASE_URL` at it, and run `npm run db:baseline` once. It verifies the schema before recording `0_init` as applied. Then apply later migrations normally. Fresh databases only need `npm run db:migrate`.

## Seed local demo data

To create a repeatable demo account and three sample habits, set `SEED_EMAIL`, `SEED_PASSWORD` (12–128 characters), and `SEED_TIMEZONE` in your local `.env`, then run:

```powershell
npm run db:seed
```

The seed command is explicit and never runs during startup, build, or migration. It requires a loopback PostgreSQL URL and local HTTP `APP_ORIGIN`, and refuses `NODE_ENV=production`. It updates the configured demo account and resets five sample habits and their recent completed or skipped entries to the documented fixture states, including paused and archived examples. Keep the seed password unique to this local app, and never copy it into shared docs or production configuration. The separate `npm run account:create` command remains the operator provisioning path.


## Architecture decisions and current boundary

- **The API owns authentication and account access.** `POST /api/accounts` validates and normalizes public registration details, creates the account and initial session in one transaction, and returns the public account with a session cookie. Passwords are stored as salted scrypt hashes. Registration and sign-in create a random session token, store only its SHA-256 hash in PostgreSQL, and send the token in an HttpOnly, SameSite=Lax cookie. Production cookies are Secure and use the `__Host-` prefix. Sessions last seven days, and sign-out revokes the current session. Unsafe API methods require the configured request origin; registration and sign-in are rate limited. Operator provisioning remains available for deployment setup.
- **The server derives the account from the session.** Habit reads are scoped to that account in the API. The browser does not choose the account whose data it can read.
- **Calendar dates use the account's IANA timezone.** The timezone is set during provisioning and Today displays that account-local date across devices. Dated entries and their date-boundary rules are later V1 work; the current schema does not store completion history.
- **The PWA is online-first.** The installable build caches a generic offline page, not account data or API responses. Users must reconnect to access or save account data.
- **Phase 1 is the foundation, not the complete habit lifecycle.** The current API supports registration, sign-in, sessions, and account-scoped habit reads. Habit creation/editing, completion or skip records, history, and pause/archive behavior remain later work.

## Run on a single VPS

The [deploy workflow](.github/workflows/deploy.yml) runs the API tests against a named PostgreSQL schema before building and publishing one Docker image for both workspaces on pushes to `main`. It pushes a commit tag to Docker Hub and deploys by image digest. From the VPS, the deploy script applies migrations, starts the release, and checks both local health and the public HTTPS endpoint at `APP_ORIGIN/api/health`.

On an amd64 Linux VPS with Docker Compose, create `/opt/apps/forward-progress` and give the SSH deploy user access to that directory and Docker. Put `APP_ORIGIN` and `DATABASE_URL` in its `.env` file. Use your public HTTPS origin for `APP_ORIGIN`. PostgreSQL runs as a separate service. If it runs on this VPS, `DATABASE_URL` can use `127.0.0.1` because the app container shares the Linux host network. For a private Docker Hub repository, sign in on the VPS as the deploy user with a pull-only token.

Set the repository Actions secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` for publishing to `DOCKERHUB_USERNAME/forward-progress`. In the `production` environment, set `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, and `VPS_KNOWN_HOSTS` from a verified SSH host key.

Point the HTTPS reverse proxy at that listener for both the UI and `/api`. For example, when Caddy directly receives public traffic:

```caddyfile
forward.example.com {
    reverse_proxy 127.0.0.1:5173
}
```

The production app trusts forwarded client IPs from loopback for sign-in rate limiting. Use a proxy that replaces incoming `X-Forwarded-For`, `X-Forwarded-Host`, and `X-Forwarded-Proto` values with its own. Caddy does this by default for direct public traffic. [Caddy header defaults](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults)

From `/opt/apps/forward-progress`, provision the first account after deployment:

```sh
docker compose --env-file .env --env-file .release.env -f compose.prod.yaml \
  exec app node apps/api/build/provision.js you@example.com Asia/Dhaka
```

If either health check fails, the deploy script restores the previous app image when one exists. Database migrations stay applied, so use migrations that are compatible with the previous app release.

## Verify Foundation

`npm run build` type-checks the API and SvelteKit code and produces the Node build. To run the API tests, set `TEST_DATABASE_URL` to a disposable local PostgreSQL database named `forward_test`, then run `npm test`. The suite applies migrations and removes the two test accounts and their fixtures when it finishes.

`GET /api/health` reports whether the app can access the Foundation tables.

API responses carry a server-generated `X-Request-Id`. Unexpected API error logs include that ID for correlation.

The Prisma PostgreSQL pool allows up to three seconds to acquire a connection. API connections use a five-second PostgreSQL statement timeout and a six-second client query timeout. On Ctrl+C or SIGTERM, the server stops accepting traffic and drains active requests before disconnecting Prisma. Shutdown has a 15-second deadline.
