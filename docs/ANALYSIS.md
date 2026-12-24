# What happens when one service goes down

I tested this on my own laptop. Parts marked **Seen** happened in that test. Parts marked **Proposed** are my ideas for production, meaning a live system with real users. I have not built or tested those.

## What happens when a service goes down

People who use that service get errors or no answer. The other services keep working, unless they depend on the one that is down. Then the problem can spread: requests become slow, queues fill up, and too many retries (sending the same request again) add even more load.

**Seen:** my three sample services do not depend on each other. When I stopped service B, A and C stayed `UP`.

## What /health showed

**Seen:** on 24 December 2026 I stopped service B while all three were `UP`. After 18.4 seconds, `/health` showed `DEGRADED`, which means that one or two services are down. This is the report, cut down to the main fields:

```json
{
  "status": "DEGRADED",
  "endpoints": [
    {
      "name": "service-b",
      "status": "DOWN",
      "status_since": "2026-12-24T12:45:03.894Z",
      "last_error": "connection_failed",
      "consecutive_failures": 2,
      "checks_total": 3,
      "checks_failed": 2,
      "success_percent": 33.3
    }
  ]
}
```

In an earlier run it took 12 seconds. The time depends on how soon after a check the service stops. My target is 25 seconds. When I started B again, it was `UP` after 10.3 seconds.

A service is `DOWN` only after two failed checks in a row, so one short network problem does not cause a false alarm.

The HTTP code (the number a web server sends with every answer) stayed 200. It only says that the health check service itself is working. The `status` field describes the three services. With all three stopped, the report said `DOWN`, still with HTTP 200, in about 3 milliseconds.

## How I would detect it in production

**Proposed:** a monitoring tool reads `/health` every 30 seconds. It must look at the `status` field, not only at the HTTP code. Uptime Kuma and Datadog are two examples of such tools.

| Alert rule | How urgent | Who receives it |
|---|---|---|
| `DEGRADED` for more than 1 minute | High | The engineer on call and the team that owns the service |
| `DOWN` | Critical: act now | The engineer on call and the teams that own the services |
| No answer from `/health` | Critical: we cannot see anything | The engineer on call and the team that owns the health check service |

The alert message gives the service name, since when it is down, and `last_error`. The engineer first checks if the service is running, then its logs and its latest change.

I would also watch the errors and response times of real users, because they can show problems that a simple check misses.

## Who watches the health check service

If the health check service stops, it cannot report its own failure. **Proposed:** an outside monitor, running somewhere else, checks that `/health` answers. No answer is also an alert.

## Limits of this service

- Results are kept in memory, so a restart loses them.
- It runs in one place, so it cannot tell a failed service from a network problem near itself.
- It can miss a very short failure between two checks.
- It only looks at the HTTP code. A service can answer 200 and still give wrong data.
- It sends no alerts by itself.
