# Health Check Service

A small service that checks three web endpoints again and again, and reports which ones are working at one address: `GET /health`.

> **Status:** the three sample services, the settings, the health checker and the `/health` report work. The checker also logs when a service goes up or down.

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

## Sample services

These are three tiny services to switch off and on for the demo. Open three terminals in the project folder and run one command in each:

```bash
npm run service:a
npm run service:b
npm run service:c
```

Each one prints its address, for example `http://localhost:3001/health`. Press `Ctrl + C` in a terminal to stop that service. The other two keep running.

## See the report

With the service running, open <http://localhost:4000/health>. It shows one overall status, and the status and metrics of each service.

| Overall status | Meaning |
|---|---|
| `UP` | All three services are up |
| `DEGRADED` | One or two services are down |
| `DOWN` | All three services are down |
| `UNKNOWN` | No service is known to be down, but at least one has not been checked enough yet |

The page answers HTTP 200 even when a service is down. The HTTP code only says that the health check service itself is running, so read the `status` field to see how the three services are doing.

Opening the page does not start a check. It shows the latest saved results, so it stays fast even when every service is down.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the service and restarts it when you change the code |
| `npm start` | Runs the service |
| `npm run service:a` | Runs sample service A on port 3001 |
| `npm run service:b` | Runs sample service B on port 3002 |
| `npm run service:c` | Runs sample service C on port 3003 |
| `npm test` | Runs the automated tests |
| `npm run typecheck` | Looks for type mistakes in the TypeScript code |

## Settings

The settings live in a file called `.env`, which is never uploaded to GitHub. [.env.example](.env.example) lists them with safe example values.

| Setting | Meaning | Required? |
|---|---|---|
| `PORT` | The port this service runs on | No, the default is 4000 |
| `CHECK_INTERVAL_MS` | Time between checks (10000 = 10 seconds) | No, the default is 10000 |
| `REQUEST_TIMEOUT_MS` | Longest wait for a reply (3000 = 3 seconds) | No, the default is 3000 |
| `SERVICE_A_NAME`, `SERVICE_A_URL` | Name and address of the first endpoint; B and C work the same way | Yes, for A, B and C |

Each address must start with `http://` or `https://`, and must not contain a user name or password. If a setting is wrong, the app refuses to start and lists every problem.

All settings are read and checked at startup. The health checker uses them.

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
