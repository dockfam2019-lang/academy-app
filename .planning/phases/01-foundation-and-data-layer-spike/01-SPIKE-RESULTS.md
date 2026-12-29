# Phase 1: Deployed Database Test Results

Verdict: PASS

Three clean runs in a row against deployed Cloudflare D1, on one commit. No run was left out: these are the only deployed runs made. The numbers come from the files in `spike-runs/`, and `apps/api/scripts/check-runs.mjs` works out the verdict from them.

## Setup

| Item | Value |
|---|---|
| Date | 2026-12-29 |
| Commit tested | `d0cb179d9e5a63299888bef5f1b32c355f8a05ef` |
| Where to find the runner later | `apps/api/scripts/spike.mjs` and `apps/api/src/spike/` in that commit |
| Worker and database | academy-app-dev, academy-dev |
| D1 region | WNAM (western North America), read replication off |
| wrangler | 4.177.0 |
| Client | One Mac, Node 24.15.0, up to 200 requests at once |

## Seats, queue and rooms

Every value was read from the database after the step, not taken from the answers.

| Step | Expected | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|
| Naive control, 200 parallel, 30 seats: confirmed | more than 30 | 40 | 40 | 40 |
| 200 parallel signups, 30 seats: confirmed | 30 | 30 | 30 | 30 |
| Waitlisted | 170 | 170 | 170 | 170 |
| Duplicate signups | 0 | 0 | 0 | 0 |
| Seat counter | 30 | 30 | 30 | 30 |
| 20 repeated signups: rows changed | 0 | 0 | 0 | 0 |
| The third person in line has a seat in an overlapping session | yes | yes | yes | yes |
| 10 parallel cancels: confirmed | 30 | 30 | 30 | 30 |
| Waitlisted | 160 | 160 | 160 | 160 |
| Cancelled | 10 | 10 | 10 | 10 |
| Seat counter | 30 | 30 | 30 | 30 |
| Promotions recorded | 10 | 10 | 10 | 10 |
| Promoted people are the first 10 eligible, in order | yes | yes | yes | yes |
| The person with a conflict still waits | yes | yes | yes | yes |
| Mixed race: seat counters equal the real seats | 35 and 20 | 35 and 20 | 35 and 20 | 35 and 20 |
| Mixed race: seats taken, within capacity | 35 and 20 | 35 and 20 | 35 and 20 | 35 and 20 |
| Mixed race: duplicate signups | 0 | 0 | 0 | 0 |
| Mixed race: people with a seat in both sessions | 0 | 0 | 0 | 0 |
| Room, one after another: overlap refused, back-to-back allowed | yes | yes | yes | yes |
| Room, 20 parallel creates for one slot: created | 1 | 1 | 1 | 1 |
| Rows left after cleanup | 0 | 0 | 0 | 0 |

The mixed race is 151 requests in random order: 130 signups across two overlapping sessions, 20 cancels and 1 capacity raise from 30 to 35.

## Errors and response times

| Measure | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Started (UTC) | 19:01:16 | 19:02:42 | 19:03:59 |
| First-try failures | 0 | 0 | 0 |
| Retries | 0 | 0 | 0 |
| Lost requests | 0 | 0 | 0 |
| 200 parallel signups: p50 | 466 ms | 332 ms | 344 ms |
| p95 (limit 3000 ms) | 480 ms | 376 ms | 357 ms |
| max | 482 ms | 389 ms | 363 ms |
| Mixed race: p50 / p95 / max | 378 / 389 / 391 ms | 282 / 291 / 293 ms | 375 / 387 / 389 ms |
| 10 parallel cancels: p50 / p95 / max | 110 / 145 / 145 ms | 181 / 182 / 182 ms | 105 / 117 / 117 ms |
| Estimated rows written | 4,953 | 4,969 | 4,944 |

The estimates add up to 14,866 rows, under the 40,000 budget. Cloudflare's own counter went up by 6,904 for the three runs and was the same a few minutes later, so the estimate is probably too high.

## Reading these numbers

- The control confirmed exactly 40 each time, so about 10 signups overlapped between "count" and "save". The race was real, but on this path it was about 10 wide at the database, not 200 wide. Why it is the same number each time was not established.
- The burst answers arrived close together (p50 is near max). A separate check with only read requests showed the same bunching for requests that read the database, but not for requests that skip it. The same client saw a normal spread against a local server that works one request at a time. So the bunching seems to come from Cloudflare's side. The cause was not established.
- All requests came from one computer through one Cloudflare data center. Real attendees will be spread over more connections.

## Earlier runs

None. Runs 1 to 3 are the only deployed runs.

## Not tested

- 1,000 users at once. This test used 200 (planned for Phase 10).
- Requests from many networks and places at the same time.
- Retries after a real failure: no request failed, so the retry path was not used.
- Real event data. Everything here was made up and deleted after each run.
- Better Auth on D1 (Phase 2).

## State afterwards

The SPIKE_TOKEN secret is deleted. The spike routes and the demo write routes return 404, also with the old token. The database has no spike rows left; the empty table `spike_naive_signups` and the route code are removed in plan 01-07.
