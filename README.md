# Health Check Service

A small service that checks three web services again and again, and reports which ones are working at one address: `GET /health`. I built it as a take-home assignment for Npontu Technologies.

- [Failure analysis](docs/ANALYSIS.md): what happens when one service goes down, and how I would detect it in production
- [Requirements (SRS)](docs/SRS.md): the full plan

## Run it

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 24 (22.12 or newer also works). On Windows, use PowerShell.

**1. Install it.** Open a terminal and run:

```bash
git clone https://github.com/Dadzie15/health-check-service.git
cd health-check-service
npm install
cp .env.example .env
```

**2. Open four terminals.** Keep this one and open three more. Each one must be inside the `health-check-service` folder. Run one command in each, in this order:

| Terminal | Command | What you should see |
|---|---|---|
| 1 | `npm run service:a` | `service-a is running on http://localhost:3001/health` |
| 2 | `npm run service:b` | `service-b is running on http://localhost:3002/health` |
| 3 | `npm run service:c` | `service-c is running on http://localhost:3003/health` |
| 4 | `npm start` | `Health check service is running on http://localhost:4000` |

**3. Open the report** at <http://localhost:4000/health>. The first `status` should be `UP`.

If the sample services are not running, the report shows them as `DOWN` after about 10 seconds. To stop a program, press `Ctrl + C` in its terminal.

If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.

## Try the demo

1. Stop service B: press `Ctrl + C` in terminal 2.
2. Wait up to 25 seconds and refresh the report. The overall status is `DEGRADED`, `service-b` is `DOWN`, and the other two are still `UP`.
3. Start it again with `npm run service:b`. After the next check, in about 10 seconds, everything is `UP`.

Terminal 4 also shows a log line each time a service goes up or down.

## Read the report

The first `status` is the overall status. Below it, each service has its own status and metrics (numbers such as response time and failed checks).

| Overall status | Meaning |
|---|---|
| `UP` | All three services are up |
| `DEGRADED` | One or two services are down |
| `DOWN` | All three services are down |
| `UNKNOWN` | No service is known to be down, but at least one has not been checked enough yet |

The SRS explains [every field](docs/SRS.md#41-response-fields).

## How it works

1. At startup, the app reads the settings.
2. It checks all three services at once, then again every 10 seconds, each on its own timer.
3. A check passes when the service answers with an HTTP code from 200 to 299 within 3 seconds.
4. The app saves the latest results, and logs a line when a status changes.
5. `/health` only reads the saved results. It never starts a check, so a slow service cannot slow it down.

## Design choices

- **Two failures before `DOWN`:** one short network problem does not cause a false alarm.
- **HTTP 200 from `/health`, even when a service is down:** the HTTP code says that this app is running, and the `status` field says how the three services are doing.
- **Results kept in memory:** this keeps the project small and needs no database, but a restart clears the results.

## Tests

```bash
npm test
```

This runs 71 tests, including the seven acceptance tests from the SRS (AT-1 to AT-7). You do not need to start anything first.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Runs the service |
| `npm run dev` | Runs the service and restarts it when you change the code |
| `npm run service:a` | Runs sample service A on port 3001 |
| `npm run service:b` | Runs sample service B on port 3002 |
| `npm run service:c` | Runs sample service C on port 3003 |
| `npm test` | Runs the automated tests |
| `npm run typecheck` | Looks for type mistakes in the TypeScript code |

## Settings

The settings live in a file called `.env`, which is never uploaded to GitHub. [.env.example](.env.example) lists them with safe example values. Restart the app after you change one.

| Setting | Meaning | Required? |
|---|---|---|
| `PORT` | The port this service runs on | No, the default is 4000 |
| `CHECK_INTERVAL_MS` | Time between checks (10000 = 10 seconds) | No, the default is 10000 |
| `REQUEST_TIMEOUT_MS` | Longest wait for a reply (3000 = 3 seconds) | No, the default is 3000 |
| `SERVICE_A_NAME`, `SERVICE_A_URL` | Name and address of the first service; B and C work the same way | Yes, for A, B and C |

Each address must start with `http://` or `https://`, and must not contain a user name or password. If a setting is wrong, the app refuses to start and lists every problem.

## Folders

| Place | What goes there |
|---|---|
| `src/app.ts` | Builds the web app |
| `src/server.ts` | Starts the web app and the checks |
| `src/config/` | Reads the settings |
| `src/health/` | Checks the services and remembers the results |
| `src/routes/` | The `/health` page |
| `src/logger/` | Writes a log line when a service goes up or down |
| `sample-services/` | Three tiny services to switch off and on for the demo |
| `tests/` | The automated tests |
| `docs/` | The requirements (SRS) and the failure analysis |
