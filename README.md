# Health Check Service

A small service that checks three web endpoints again and again, and reports which ones are working at one address: `GET /health`.

> **Status:** the project is set up, but the checker, the `/health` report and the sample services are not built yet.

The full plan is in [docs/SRS.md](docs/SRS.md).

## Run it

You need [Node.js](https://nodejs.org) 24 (22.12 or newer also works).

```bash
git clone https://github.com/Dadzie15/health-check-service.git
cd health-check-service
npm install
cp .env.example .env
npm run dev
```

You should see `Health check service is running on http://localhost:4000`. Press `Ctrl + C` to stop it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the service and restarts it when you change the code |
| `npm start` | Runs the service |
| `npm test` | Runs the automated tests |
| `npm run typecheck` | Looks for type mistakes in the TypeScript code |

## Settings

The settings live in a file called `.env`, which is never uploaded to GitHub. [.env.example](.env.example) lists them with safe example values.

| Setting | Meaning |
|---|---|
| `PORT` | The port this service runs on |
| `CHECK_INTERVAL_MS` | Time between checks (10000 = 10 seconds) |
| `REQUEST_TIMEOUT_MS` | Longest wait for a reply (3000 = 3 seconds) |
| `SERVICE_A_NAME`, `SERVICE_A_URL` | Name and address of the first endpoint; B and C work the same way |

Only `PORT` is used so far. The others are ready for the checker.

## Folders

| Place | What goes there |
|---|---|
| `src/app.ts` | Builds the web app |
| `src/server.ts` | Starts the web app |
| `src/config/` | Reads the settings |
| `src/health/` | Checks the endpoints and remembers the results |
| `src/routes/` | The `/health` page |
| `src/logger/` | Writes a log line when a service goes up or down |
| `sample-services/` | Three tiny services to switch off and on for the demo |
| `tests/` | The automated tests |
| `docs/` | The requirements document (SRS) |
