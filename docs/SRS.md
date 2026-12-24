# Health Check Service

## Software Requirements Specification

**Date:** 23 December 2026  
**Prepared for:** Npontu Technologies – Platforms Developer Officer Intern  
**Prepared by:** Samuel Amanful Dadzie

---

## 1. Introduction

The Health Check Service monitors three web endpoints and reports which services are working and which are not through one address: `GET /health`.

This document defines what the service must do and the recommended technologies for implementing it.

### 1.1 Assignment

Npontu Technologies provided the following task for the Platforms Developer Officer Intern role:

> Build a simple health check service that monitors 3 endpoints and exposes metrics via /health. Then write a brief analysis of what happens when one service goes down and how you'd detect it in production.

The assignment does not prescribe a programming language or framework. The technology choices in this document are recommendations for implementing the requirements.

### 1.2 Scope

**In scope**

- Monitor three HTTP endpoints.
- Read endpoint names and addresses from configuration.
- Check endpoints repeatedly and independently.
- Keep the latest health results and metrics in memory.
- Expose the results through `GET /health`.
- Log endpoint status changes.
- Include three sample services that can be stopped separately for demonstration.
- Provide automated tests and a short production-failure analysis.

**Out of scope**

- A web dashboard or frontend.
- A database or persistent metrics storage.
- User accounts and authentication.
- Email or SMS notifications.
- Automatically restarting failed services.
- Deployment to a paid hosting platform.

The production analysis may explain how a monitoring platform could send alerts, but building an alerting system is not required.

### 1.3 Terms

| Term | Meaning |
|---|---|
| Endpoint | A web address that a service responds to |
| Monitored service | One of the three services being checked |
| Health check | An HTTP request used to determine whether an endpoint is responding correctly |
| Timeout | The maximum time a check waits for a response |
| Metrics | Measurements such as response time and failed-check counts |
| Status | The health check service's result for an endpoint: `UP`, `DOWN` or `UNKNOWN` |

---

## 2. Overall Description

The application performs two jobs at the same time:

1.  A background checker sends requests to the three configured endpoints.
2.  The Express API responds to requests for `/health` using the latest results already stored in memory.

The `/health` request must not start new endpoint checks. This means a slow or unavailable monitored service cannot make the health report itself slow.

### 2.1 Users

| User | Need |
|---|---|
| Operator | Quickly see which service is down, when its status changed and why |
| Monitoring tool | Read a predictable machine-readable report and decide whether to raise an alert |
| Npontu reviewer | Run the project, stop a sample service and observe the health report change |

### 2.2 User Stories

- **US-1:** As an operator, I want one address that shows the status of all three services so I do not have to check each one manually.
- **US-2:** As an operator, I want to see when and why a service went down so I know where to start investigating.
- **US-3:** As a monitoring tool, I want a predictable JSON report so that it can detect problems automatically.
- **US-4:** As a reviewer, I want to stop one sample service and see the report change so I can confirm that failure detection works.

### 2.3 Assumptions

- The three endpoints accept ordinary HTTP `GET` requests and do not require authentication.
- One instance of the health check service runs on one machine.
- Results and counters are stored in memory and reset when the application restarts.
- All checks are made from the health check service's machine. A network problem between that machine and an endpoint may look like a service failure.
- The three sample services are for local demonstration and testing.

---

## 3. Functional Requirements

Every requirement below is marked **Must**, which means it is necessary for the submission.

| ID | Requirement | Priority | Origin |
|---|---|---|---|
| FR-1 | Monitor three configured HTTP endpoints. | Must | Assignment |
| FR-2 | Read each endpoint's name and URL from configuration so they can be changed without editing application code. | Must | Assumption |
| FR-3 | Run the first health checks immediately after startup, then check each endpoint repeatedly. The default interval between later checks is 10 seconds and must be configurable. | Must | Assumption |
| FR-4 | Count a check as successful only when the endpoint returns an HTTP status from 200 to 299 within the timeout. Redirects and other status codes count as failures. | Must | Assumption |
| FR-5 | Give each endpoint its own check so one slow or unavailable endpoint does not prevent the others from being checked. | Must | Assumption |
| FR-6 | Mark an endpoint `DOWN` after two consecutive failed checks and `UP` after one successful check. Before either condition is met, its status is `UNKNOWN`. | Must | Assumption |
| FR-7 | Record the metrics defined in Section 4 for each endpoint. | Must | Assignment (metrics), assumption (specific fields) |
| FR-8 | Return the overall status and the metrics for every endpoint from `GET /health`. | Must | Assignment |
| FR-9 | Calculate the overall status using the rules in Section 3.1. | Must | Assumption |
| FR-10 | Serve `/health` from the latest stored results without starting new checks. | Must | Assumption |
| FR-11 | Return HTTP 200 from `/health` while the health check application itself is running, even if one or more monitored services are down. | Must | Assumption |
| FR-12 | Log each endpoint status change with its name, previous status, new status, timestamp and a short reason. | Must | Assumption |
| FR-13 | Refuse to start when required configuration is invalid and explain the problem. | Must | Assumption |
| FR-14 | Include three small sample services that can be stopped independently for demonstration. | Must | Assumption |

### 3.1 Health Status Rules

**Individual endpoint status**

- `UP`: the endpoint has passed a check and has not since failed two in a row.
- `DOWN`: the endpoint has failed two consecutive checks.
- `UNKNOWN`: there is not yet enough information to classify the endpoint as `UP` or `DOWN`.

**Overall status**

| Overall status | Condition |
|---|---|
| `UP` | All three endpoints are `UP`. |
| `DEGRADED` | One or two endpoints are `DOWN`. |
| `DOWN` | All three endpoints are `DOWN`. |
| `UNKNOWN` | No endpoint is `DOWN`, but at least one endpoint is `UNKNOWN`. |

If one endpoint is `DOWN` while another is still `UNKNOWN`, the overall status is `DEGRADED`, because at least one monitored service is already known to be unavailable.

### 3.2 Check and Failure Rules

- Run the first checks immediately after startup; do not wait for the first 10-second interval.
- Default interval between later checks: **10 seconds**.
- Default request timeout: **3 seconds**.
- A successful check is an HTTP response with a status code from **200 through 299** received within the timeout.
- Redirect responses must count as failures. The implementation must prevent the HTTP client from automatically following redirects (for example, use Fetch with `redirect: "manual"`).
- A timeout, connection failure or non-2xx response is a failed check.
- A single failed check increases the failure counters but does not immediately mark an `UP` endpoint as `DOWN`.
- Two consecutive failed checks mark the endpoint `DOWN`.
- One successful check marks an endpoint `UP` again.
- Each endpoint is checked independently.
- The health report reads the latest saved results and does not wait for a new check.

The two-failure rule helps avoid treating a brief network interruption as a confirmed outage.

### 3.3 Why `/health` Returns HTTP 200

The HTTP status code describes whether the health check application itself can serve the report. The JSON `status` field describes the condition of the three monitored services.

Therefore, `/health` returns HTTP 200 when the health check application is operating, even if the JSON reports `DEGRADED` or `DOWN`. An external monitoring tool must inspect the JSON `status` field rather than relying only on the HTTP response code.

---

## 4. The `/health` Report

The endpoint returns JSON, a format that people and software tools can read.

### 4.1 Response Fields

| Field | Meaning |
|---|---|
| `status` | Overall health status at the top level of the response |
| `generated_at` | Time the report was generated |
| `endpoints` | Array containing the status and metrics for each monitored endpoint |
| `endpoints[].name` | Individual endpoint name from configuration |
| `endpoints[].status` | Individual endpoint health status |
| `endpoints[].status_since` | Time the endpoint entered its current status |
| `endpoints[].last_checked_at` | Time of the most recent check |
| `endpoints[].response_time_ms` | Duration of the latest check in milliseconds, or `null` if no response was received |
| `endpoints[].http_code` | Latest HTTP response code, or `null` if no response was received |
| `endpoints[].last_error` | Short failure reason: `timeout`, `connection_failed` or `bad_status`; otherwise `null` |
| `endpoints[].consecutive_failures` | Number of consecutive failed checks |
| `endpoints[].checks_total` | Total checks since the application started |
| `endpoints[].checks_failed` | Failed checks since the application started |
| `endpoints[].success_percent` | Percentage of checks that succeeded since the application started |

Before an endpoint's first check finishes, its status is `UNKNOWN`, its counters are `0`, and `last_checked_at`, `response_time_ms`, `http_code`, `last_error` and `success_percent` are `null`. Its `status_since` is the time the application started.

### 4.2 Example Response

The following is an illustrative response showing one service down:

```json
{
  "status": "DEGRADED",
  "generated_at": "2026-12-23T10:19:52Z",
  "endpoints": [
    {
      "name": "service-a",
      "status": "UP",
      "status_since": "2026-12-23T10:00:00Z",
      "last_checked_at": "2026-12-23T10:19:50Z",
      "response_time_ms": 42,
      "http_code": 200,
      "last_error": null,
      "consecutive_failures": 0,
      "checks_total": 120,
      "checks_failed": 0,
      "success_percent": 100.0
    },
    {
      "name": "service-b",
      "status": "DOWN",
      "status_since": "2026-12-23T10:19:30Z",
      "last_checked_at": "2026-12-23T10:19:50Z",
      "response_time_ms": null,
      "http_code": null,
      "last_error": "connection_failed",
      "consecutive_failures": 4,
      "checks_total": 120,
      "checks_failed": 4,
      "success_percent": 96.7
    },
    {
      "name": "service-c",
      "status": "UP",
      "status_since": "2026-12-23T10:00:00Z",
      "last_checked_at": "2026-12-23T10:19:50Z",
      "response_time_ms": 38,
      "http_code": 200,
      "last_error": null,
      "consecutive_failures": 0,
      "checks_total": 120,
      "checks_failed": 0,
      "success_percent": 100.0
    }
  ]
}
```

The values above are examples. The actual response must use results produced by the running application.

---

## 5. Non-Functional Requirements

These targets are assumptions added to make the project testable; they were not specified by Npontu.

| ID | Area | Requirement |
|---|---|---|
| NFR-1 | Detection speed | With default settings, a stopped service should be marked `DOWN` within 25 seconds. |
| NFR-2 | Response speed | `/health` should respond within 200 milliseconds on the same machine, even when all monitored services are down. |
| NFR-3 | Reliability | The health check application must continue running and checking when any or all monitored services are unavailable. |
| NFR-4 | Security | No passwords or secret keys are committed to the repository. Reports and logs must not expose full endpoint URLs or raw error details. |
| NFR-5 | Safety | Checks use only HTTP `GET` requests and must not modify data on monitored services. |
| NFR-6 | Ease of use | A new user should be able to run the application using the README in about 10 minutes. |
| NFR-7 | Testability | Automated tests cover the acceptance tests and can be run with one command. |
| NFR-8 | Portability | The project runs on an ordinary laptop without paid services. |
| NFR-9 | Consistency | All timestamps use UTC and ISO 8601 format. |

The 25-second detection target is based on the 10-second check interval, two consecutive failures and a maximum 3-second timeout. The precise detection time depends on when the service fails relative to the next scheduled check.

---

## 6. Acceptance Tests

The project is complete when the following behaviours have been tested.

| ID | Given | When | Then |
|---|---|---|---|
| AT-1 | All three sample services are running | Initial checks finish and `/health` is opened | Overall status is `UP`, and all three endpoints show their metrics. |
| AT-2 | All three services are `UP` | One service is stopped and the system is allowed to check for up to 25 seconds | The stopped service becomes `DOWN`, the other two remain `UP`, overall status becomes `DEGRADED`, and `/health` still returns HTTP 200. |
| AT-3 | One service is `DOWN` | That service is started again and the next successful check completes | It becomes `UP`, and logs show the status change down and the recovery. |
| AT-4 | All three services are `UP` | One check fails and the next check succeeds | The endpoint does not become `DOWN`, but its failed-check counter increases. |
| AT-5 | One endpoint takes longer than 3 seconds to respond | Its health check runs twice consecutively | Each request times out; the first failure increases the failure counters without immediately marking an `UP` endpoint `DOWN`; the second consecutive failure marks it `DOWN`; the other endpoints continue to be checked independently. |
| AT-6 | All three services are stopped | `/health` is opened after the failure threshold is reached | It responds within 200 milliseconds with HTTP 200 and overall status `DOWN`. |
| AT-7 | An endpoint URL is missing or invalid in configuration | The application starts | The application refuses to start and identifies the configuration problem. |

---

## 7. Recommended Technology Stack

The assignment does not prescribe a language or framework. The following stack is recommended because it is lightweight, suitable for a small backend service and supports the requirements without introducing unnecessary infrastructure.

| Area | Recommended technology | Purpose |
|---|---|---|
| Programming language | TypeScript | Provides static types and helps catch mistakes during development. |
| Runtime | Node.js (LTS) | Runs the backend application. |
| Backend framework | Express.js | Defines and serves the `GET /health` API endpoint. |
| HTTP client | Native Fetch API | Sends HTTP requests to the three monitored endpoints. Redirects are not automatically followed, so redirect responses can be counted as failures. |
| Scheduling | Node.js timers | Runs the checks repeatedly at the configured interval. |
| Timeout handling | `AbortController` | Stops a request when it exceeds the configured timeout. |
| In-memory storage | JavaScript `Map` or typed objects | Stores the latest endpoint results and counters while the process runs. |
| Logging | Pino | Writes structured logs when an endpoint changes status. |
| Configuration | dotenv and environment variables | Loads the endpoint configuration and check settings without hard-coding them. |
| Automated testing | Vitest | Tests health-check logic, status transitions, metrics and API behaviour. |
| API testing | Postman | Allows manual testing of `GET /health`. |
| Version control | Git and GitHub | Tracks changes and hosts the code repository for submission. |
| Package manager | npm | Installs dependencies and runs project scripts. |

### 7.1 Why This Stack?

- **TypeScript** makes the status values, configuration and metrics easier to define consistently.
- **Node.js** supports asynchronous HTTP requests, which suit monitoring multiple endpoints.
- **Express.js** provides a simple way to expose `/health`.
- **Native Fetch API** avoids an extra HTTP-client dependency.
- **Pino** provides structured application logs without needing a logging platform.
- **Vitest** supports automated tests for success, failure, timeout and recovery cases.
- **Postman** provides a convenient way to inspect the JSON response manually.

### 7.2 Suggested Project Structure

```text
health-check-service/
├── src/
│   ├── config/
│   │   └── endpoints.ts
│   ├── health/
│   │   ├── checker.ts
│   │   ├── health-store.ts
│   │   ├── health.types.ts
│   │   └── scheduler.ts
│   ├── routes/
│   │   └── health.route.ts
│   ├── logger/
│   │   └── logger.ts
│   ├── app.ts
│   └── server.ts
├── sample-services/
│   ├── service-a.ts
│   ├── service-b.ts
│   └── service-c.ts
├── tests/
│   ├── checker.test.ts
│   ├── health-route.test.ts
│   └── status.test.ts
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

This is a suggested starting structure. The implementation may adjust filenames while keeping the responsibilities clear.

### 7.3 Configuration

Endpoint names and URLs should be configurable. For example, the project can use environment variables:

```env
PORT=4000
CHECK_INTERVAL_MS=10000
REQUEST_TIMEOUT_MS=3000

SERVICE_A_NAME=service-a
SERVICE_A_URL=http://localhost:3001/health

SERVICE_B_NAME=service-b
SERVICE_B_URL=http://localhost:3002/health

SERVICE_C_NAME=service-c
SERVICE_C_URL=http://localhost:3003/health
```

The `.env` file must be excluded from Git. A `.env.example` file should show the required variable names with safe local example values.

### 7.4 Technologies Not Required

The current requirements do not justify adding:

- React or Next.js, because no user-facing frontend is requested.
- MySQL or PostgreSQL, because metrics are intentionally stored in memory.
- Redis, because the project runs as one application instance.
- Kubernetes, because orchestration is outside the assignment's scope.
- A paid monitoring platform, because the project must run locally without paid services.

Docker may be added as an optional convenience, but it is not required to meet the SRS.

---

## 8. Production Failure Analysis

The submission must include a brief analysis of approximately one page that answers the following questions:

1.  What happens to users and the other services when one monitored service goes down?
2.  What does `/health` report, using the actual results from acceptance test AT-2?
3.  How could the failure be detected in production, including what alert would be raised and who would receive it?
4.  Who monitors the health check service itself?
5.  What limitations does this health check service have, and what problems might it fail to detect?

The analysis must distinguish between what was observed during the local demonstration and what is proposed for a real production environment. Do not claim that an alert was sent unless an alerting integration was actually implemented and tested.

---

## 9. Submission

The assignment requests the software and written analysis.

Submit:

- **GitHub repository:** source code, tests and a README explaining installation, configuration, running and testing.
- **Written analysis:** approximately one page, based on the actual demonstration results and the production questions in Section 8.
- **Submission document or PDF:** include the GitHub repository link and upload it through the Npontu job portal.

The assignment states that submission is due three days after the job application. The application was sent on 23 December 2026, so the deadline is **26 December 2026**.

---

## 10. Open Decisions and Implementation Notes

| Decision | Current recommendation |
|---|---|
| Which three endpoints should be monitored? | Use three small local sample services that can be stopped independently. |
| Check interval | Use 10 seconds by default; make it configurable. |
| Request timeout | Use 3 seconds by default; make it configurable. |
| Number of consecutive failures before `DOWN` | Use two consecutive failures. |
| Where should metrics be stored? | In memory, as specified in this SRS. |
| Which technologies should be used? | Use the stack in Section 7. |
| Is a frontend or database needed? | No, not for the current assignment. |
| What is the exact submission deadline? | 26 December 2026, three days after the application was sent on 23 December 2026. |

**Important:** The check interval, timeout, failure threshold and detailed metrics are design assumptions added to make the brief implementable and testable. They are not additional instructions confirmed by Npontu Technologies.
