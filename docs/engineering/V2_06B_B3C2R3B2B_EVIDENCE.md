# Bridge B3c-2R3B-2B — V1 privacy firewall implementation evidence

**Status:** IMPLEMENTED IN ISOLATED DRAFT PR #69 / **SECURITY AND MERGE GATE BLOCKED UNTIL FINAL HEAD CI AND ALL F01–F24 CLOSE**.
**Started:** 2026-12-17. **Source base:** `main@11263c59a0fcf6231ef2f82186f49dfac7051d53`, prior 2A test-only PR #67 merged and 10/10 postmerge checks PASS. **No hosted V2 activation.**
**Approval:** Founder approved the revised 16-file path allowlist in draft docs [PR #68](https://github.com/rayadinaveen98-ship-it/bridge/pull/68), with test-only PostgreSQL 18 and no source merge or hosted change. Implemented changes remain within the approved allowlist.

## Security changes under test

- `apps/api/src/v2/v1_firewall.mjs` provides a fixed, nullable-policy old-V1 room predicate; V2-marked/unknown versions and nonexistent room IDs return uniform `404 resource_unavailable` rather than falling through to V1 reads or writes.
- `postgres.mjs` uses an early marker check **inside the same room transaction before the plaintext idempotency lookup/INSERT**, before peer/Keep/close and before SSE authorization, with a common advisory mutex `714411` acquired before room locks and a 2-second lock timeout for room-bound operations. V1 Unblock now uses a transaction and that shared mutex; it does not reopen any room.
- V1 bootstrap and queue responses filter out V2-marked conversation IDs; V1 connection listings exclude V2-marked relations and V2-aliased relations. **Bootstrap preserves the original nontransactional read contract** to avoid altering unrelated V1 test expectations; cross-marker cutover races for bootstrap remain a separately testable hold. No live V2 cutover approved.
- `http.mjs` + `live.mjs` allow SSE hint/heartbeat delivery only within a current legacy authorization callback; marker changes, Block, expiry or caller revocation close streams before a new hint. `outbox.mjs` filters V2-marked conversations before claims and rechecks markers before publication; no plaintext in notification events.
- Prior **TB-L01/TB-L02** unsafe reproductions from the -2A laboratory have been converted to **new safe-deny/serialized-lock regression assertions** in the original test path. The historical reproduced vulnerabilities remain documented in `V2_06B_B3C2R3B2A_EVIDENCE.md`; test-success semantics have not been silently inverted.

## F01–F24 implementation acceptance ledger

Each case receives an explicit classification; passing a synthetic case is not hosted certification. Any PARTIAL/BLOCKED case prevents full B3c-2R3B-2B release approval.

| Case | Scope in isolated tests | Current evidence classification |
|---|---|---|
| F01 | Existing V1 random message read/write and idempotency | PENDING final-head PG18 |
| F02 | Existing V1 direct message and list | PENDING final-head PG18 |
| F03 | V2 random room old GET denied | PENDING final-head PG18 |
| F04 | V2 random POST no plaintext/outbox/sequence | PENDING final-head PG18 |
| F05 | V2 direct GET/POST denied | PENDING final-head PG18 |
| F06 | V2 room SSE open denied | PENDING final-head PG18 |
| F07 | Old already-open SSE revocation | PENDING final-head PG18; async/publish race review remains |
| F08 | V1 bootstrap/queueStatus V2 marker filtered | PARTIAL: read-only bootstrap cutover concurrency not certified |
| F09 | Peer, connections and V2 relation metadata filtered | PENDING final-head PG18 |
| F10 | Legacy vote/Keep on marked room rejected | PENDING final-head PG18 |
| F11 | Legacy close on marked room rejected | PENDING final-head PG18 |
| F12 | Block-first legacy write denied | PENDING final-head PG18 |
| F13 | Legacy write-before-Block preservation + future denial | PENDING final-head PG18 |
| F14 | Unblock common mutex, no room/connection resurrection | PENDING final-head PG18 |
| F15 | V1 vote/close V2 mixed operations | PARTIAL: synthetic test, not full V2 SEND/Keep worker matrix |
| F16 | Cooperative admin account suspension while writer waits | PARTIAL: unknown external writers and non-cooperative admin paths not proven |
| F17 | Safety report intake without V2 history entitlement | PENDING final-head PG18; case access remains V2-07 |
| F18 | Old outbox never claims/sends V2 secure hint | PENDING final-head PG18 |
| F19 | Guessed and marked ID error parity | PARTIAL: code/status tested, timing/oracle distribution not measured |
| F20 | Transaction rollback, no unauthorized mutation | PARTIAL: no broad write-stage fault-injection matrix |
| F21 | Independent mixed-operation lock/latency smoke sample | PARTIAL: no production throughput, p95/p99, deadlock stress |
| F22 | Legacy reconnect after marker cutover denied | PENDING final-head PG18 |
| F23 | SSE abort/revocation cleans subscriber | PARTIAL: aborting in-flight V1 POST not yet proven under full concurrency |
| F24 | Legacy QA identity preservation, checked-in migrations | PARTIAL: synthetic QA only; hosted migration drift/cutover independently gated |

## Test environment and audit controls

- Dedicated `.github/workflows/bridge-v1-firewall-pg18.yml`: loopback `postgres:18` service only, no live DSN/secrets/hosted target, attestation via existing `withActualPg18SignedProof` verifies one local Docker cluster, system identifier, checked-in `0001..0008`, 37 public tables, three RLS-secure tables and migration receipt checksums.
- New `test:v2:v1-firewall:pg18` npm command; `tests/v2/compatibility/v1_firewall_pg18.test.mjs` orchestrates synthetic authenticated HTTP/SSE, V1 repository and independent SQL-client race test modules within **one attested** fixture. No actual user messages stored in CI.
- Preserve Foundation matching, PG16 integration, V2-02/04/05/06 offline suites, all six prior -2A workflow families and the converted TB-L01/TB-L02 test suite. Do not ignore failures, weaken negative assertions or run migrations on Neon/Render.
- Interim CI corrections: bootstrap transaction change conflicted with legacy unit mocks, so it was restored to a marker-filtered read; new PG18 test fixture initially referenced `tests/src` imports and a two-parameter UUID-array bind, subsequently corrected. These interim red runs are not reported as passing. **Final-head CI evidence must be entered after verification.**

## Security limitations and merge/release holds

- The PG18 code changes are repository-only and **not a production gateway**. Existing hosted role/BYPASSRLS diagnostic remains a V2 Gate H blocker; production independent JWT-capability issuer, minimal nonowner grants/RLS, real key custody, app routing, case retention, moderation and Android V2 remain independently gated.
- A V2 room marker must not be activated in hosted QA until the server version, V1 compat race protocol, migration compatibility and rollback are certified. No previous V1 private transcript can be copied into free V2 history, and no Block/Unblock can resurrect conversation or unread content.
- **Stop before merge** if any F01–F24 case remains PARTIAL/BLOCKED under the implementation brief, if final-head checks fail, if runtime source outside the approved sixteen files is required, or if any QA data or credentials would be touched.
- No actual physical Android acceptance, hosted Render/Neon inspection, billing, paid security service, public beta or final 138-case V2-16 What If? has been performed here.

## Required next evidence before merge review

1. Record final PR-head SHA, changed file set, all PG18 F tests and converted TB-L01/TB-L02 TAP, all relevant predecessor workflows and Foundation PG16 regressions.
2. Independently review remaining F08/F15/F16/F19/F20/F21/F23/F24 gaps. If a new source/test path is necessary, request a revised allowlist instead of silently extending it.
3. Keep PR #69 draft/unmerged; Gate H HOLD; obtain new founder approval for any repository merge, production code gate, hosted data query or deployment.
