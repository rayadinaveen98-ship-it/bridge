# Bridge B3c-2R3B-2B — V1 privacy firewall implementation evidence

## Execution checkpoint — 2026-12-18

**Stage:** B3c-2R3B-2B, isolated defensive verification. [PR #69](https://github.com/rayadinaveen98-ship-it/bridge/pull/69) is draft and unmerged, based on main `11263c59a0fcf6231ef2f82186f49dfac7051d53`. The exact 16 changed paths match the revised scope in [PR #68](https://github.com/rayadinaveen98-ship-it/bridge/pull/68). There is no recorded independent GitHub review. **Gate H: HOLD_V2.**

**Verified prior PR head:** `de59c0fe5a641af6a793097df3dd3401748e141b`. Checked the PR workflow runs by exact SHA and reviewed the firewall and predecessor detailed test logs. Seven workflows and nine jobs completed successfully. Firewall: 24 tests passed; predecessor trust suite: 28 passed; Foundation matching and disposable PG16 integration passed. Baseline links: [49967268125](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268125), [49967268267](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268267), [49967268217](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268217), [49967268196](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268196), [49967268145](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268145), [49967268184](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268184), [49967268083](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967268083). Some predecessor fixtures are negative controls; their green CI is not a production acceptance claim.

**Verified test delta:** `250759055364da2ada4b65093c6b78b096bb2481` adds a disposable PG18 regression for an ordinary eligible V1 message that encounters a bounded lock wait. It checks that the timed-out attempt changes no message, sequence, or notification row, and that retrying the same request records exactly one of each. This changes one already-approved test file and no application code, migration, workflow configuration, or hosted system.

**Test-delta verification:** PG18 firewall [PR run 50318198979](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198979) and [push run 50318190071](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318190071) both ran the new retry assertion and reported 25 tests passed, zero failed/skipped. F20 and F21 remain PARTIAL: this closes one rollback/retry example, not broader write-stage fault injection or sustained contention. PR workflow snapshot: [50318198917](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198917) success; [50318198915](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198915) success; [50318198892](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198892) success; [50318198979](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198979) success; [50318198942](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198942) success; [50318198975](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198975) success; [50318198901](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318198901) success. See the verified follow-up below.

**Verified rollback follow-up:** All seven PR workflows passed on the documentation checkpoint `38c8bb8a4481e62cf021ccf0ebf533132a830f27`. Test-only successor `3b440a90aeb568205f943223edcd00fad23d0135` adds an isolated PG18 check for a normal V1 send that fails before commit. It verifies that message, sequence, and notification changes all roll back, and that a retry persists exactly once. [PR run 50318712117](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712117) and [push run 50318699141](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318699141) each passed 26 tests with no failures or skips. All seven PR workflows passed on that exact source commit: [50318712228](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712228), [50318712126](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712126), [50318712251](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712251), [50318712426](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712426), [50318712137](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712137), [50318712117](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712117), [50318712249](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50318712249). This is one additional F20 rollback case, not broad write-stage or operational proof; F20 and the other eight partial cases remain open.

## Roadmap and release gates — current disposition

- **Implemented, not merged:** V1 compatibility firewall in PR #69. A green run does not close any incomplete case or substitute for independent review. Keep F07, F08, F15, F16, F19, F20, F21, F23 and F24 PARTIAL until their separate evidence is complete.
- **Next offline work:** verify all regression jobs on the exact current head and obtain independent security review. Prioritize reproducible safe recovery and preservation tests in the current allowlist. Do not claim hosted, independent issuer, or multi-worker behavior from a cooperative disposable fixture. If completing a case requires an additional file or a new runtime surface, stop that operation for explicit scope approval and continue independent authorized work.
- **First release scope recommendation, not a requirements decision:** keep the core Android Discover → Match → Talk → mutual Keep → Reconnect loop, server-enforced 30-minute accepted-message inactivity, no free chat history, and working block/report/age/consent/safety operations. Defer optional billing and broader discovery/social features. Do not defer approved privacy or safety invariants.
- **Physical and performance:** [PR #66](https://github.com/rayadinaveen98-ship-it/bridge/pull/66) was merged; the isolated profile APK was previously reported more responsive. [PERF-01](https://github.com/rayadinaveen98-ship-it/bridge/issues/65) remains open for measurements; this is not formal device sign-off or V2 evidence. Preserve current QA and separately verify the exact APK on phone and tablet before acceptance.
- **Approval gates:** independent review, complete offline acceptance, then separate founder approval before PR #69 merge. Production roles/key custody and any hosted change, V2 activation, new cost, destructive action or release need separate authorization. Android V2 and device/operational readiness follow their own gates. V2-16 What If? remains last before final founder release approval.

## Independent review handoff

Review [PR #69](https://github.com/rayadinaveen98-ship-it/bridge/pull/69) against base `11263c59a0fcf6231ef2f82186f49dfac7051d53`. The verified diff at `c541f29ede223f4c318a6382989d042a685c67d9` contains the approved 16 paths. All seven [GitHub Actions runs](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235315) succeeded at that checkpoint: [50324235315](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235315), [50324235327](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235327), [50324235449](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235449), [50324235625](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235625), [50324235333](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235333), [50324235374](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235374), [50324235548](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50324235548). The change that introduces this handoff is documentation only. Any later source change requires identifying and verifying the new SHA.

| Review lane | Evidence required to change the verdict |
|---|---|
| F07 / F23: live connection lifecycle | Independent review of revocation and cleanup guarantees across supported worker and connection lifecycles; isolated evidence for gaps the reviewer identifies. |
| F08 / F15: read and write consistency | Confirm the documented consistency guarantees for bootstrap, queue status and mixed-version operations. Keep any unsupported runtime path explicitly on hold. |
| F16: account state | Account-state ownership and writer coverage must be demonstrated independently of the cooperative test fixture. Operational or hosted claims need separate evidence and authorization. |
| F19: response privacy | Distinguish verified response/status parity from any unmeasured timing assurance. No hosted measurements are authorized. |
| F20 / F21: transaction safety and reliability | Use the existing timeout and pre-commit rollback tests as baseline evidence, not as coverage for all failure points or sustained concurrent load. |
| F24: identity and migration preservation | Review the checked-in migration and fixture evidence; do not infer that the hosted schema matches it or that cutover is authorized. |

For each lane, return the reviewed SHA, a verdict (PASS, PARTIAL, or BLOCKED), the supporting evidence, and the specific remaining requirement. A self-review, green CI, or review of a stale source SHA does not close an independent gate. This packet requests no merge or activation. Keep Gate H at HOLD_V2.

## Founder decision packet — Dec 18 follow-up

**Disposition: PARTIAL / NOT MERGE READY. Gate H: HOLD_V2.** The founder supplied a separate ChatGPT repository-and-evidence review at `f8511f6d9b5db6112b7f84d658ee5848321f77ac`. It confirmed the 16-path comparison, seven successful CI workflows, and no Android or migration changes. It was not a line-by-line independent source audit or penetration test. No independent security sign-off is claimed.

**New verified offline evidence:** Test-only `16ad35b40ccddf317a2daea5d7073b47ed1ec904` adds explicit interruption coverage after message insertion, sequence advance and notification insertion for an ordinary eligible V1 send. In all three cases, the transaction leaves no partial records and the same request retries once. [PR PG18](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158630) and [push PG18](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332148776) each passed 28 tests, zero failed or skipped. All seven PR workflows passed on this exact source SHA: [50332158542](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158542), [50332158464](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158464), [50332158504](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158504), [50332158630](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158630), [50332158618](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158618), [50332158484](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158484), [50332158436](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50332158436). F20 now has write-stage coverage for the ordinary V1 send path. It does not certify failures across other transactional paths or independently running workers.

| Decision or work lane | Exact remaining evidence or authority |
|---|---|
| Authorized offline, no founder action | F07/F23: source-level connection lifecycle and cancellation review, plus ordinary isolated cleanup evidence where supported. F08/F15: reconcile documented read consistency and mixed-version write guarantees with existing isolated evidence. F16: inventory approved in-repo account-state writers and document where cooperative evidence ends. F20: review coverage of other transaction types separately from send. F21: measure ordinary successful work in disposable CI; report sample size, elapsed time, errors and limitations. |
| Separate file or architecture approval, only if proposed | A new harness, workflow, migration or any path outside the exact 16 needs an explicit revised allowlist. Do not change common locking or read consistency just to improve synthetic results. Present the proposed change and safety regression plan together if evidence warrants it. |
| Separate hosted or operator approval | Multi-worker lifecycle and independent account-state writer evidence for F07/F16/F23; real deployment throughput and latency for F21; hosted schema/identity drift and migration/cutover evidence for F24. Do not access hosted systems or change privileges under the offline mandate. |
| Independent source-level review | Review the exact completed source SHA and provide case-level verdicts with evidence. F19 response status parity is not timing privacy; record timing as unverified unless supported by separately authorized, representative evidence. F24 checked-in migration preservation is not live certification. The AI evidence review above does not substitute for this gate. |
| Founder and physical-device gates | Keep merge, hosted work, V2 activation and public release separate. Verify Android phone/tablet behavior and measured performance on an exact authorized build; verify privacy/operations and final V2-16 What If? before a release decision. No merge approval is requested while the gate is open. |

**Performance finding:** The source uses a common transaction-scoped lock across multiple operations. That means unrelated work can wait on the same lock; the present isolated smoke run shows basic progress, not representative throughput or the cause of a device report. Keep [PERF-01](https://github.com/rayadinaveen98-ship-it/bridge/issues/65) open. Separate Android cold-open, Discover-to-match and send-to-render timings from server contention before proposing any change. No new hosted access, instrumentation, or mobile build was needed for this finding.

### F21 disposable baseline — verified Dec 18

Test-only source `37caf8db8ba85a04fb1ae0a2f8690319a871638b` ran six pairs of ordinary same-room sends (12 sends per run, concurrency two). Both [PR CI](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422341) and [push CI](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341413107) verified unique accepted message IDs, a contiguous sequence and one delivery record per message. Both PG18 runs passed 29 tests with zero failures or skips. PR sample: 46.7 ms for the batch, 5.5 ms median and 9.2 ms maximum per send. Push sample: 34.8 ms for the batch, 4.2 ms median and 7.5 ms maximum per send. Timings include pool and SQL work; they do not isolate lock wait or show cross-room scaling, mobile performance or production throughput. F21 remains PARTIAL and PERF-01 remains open. Exact-source PR workflows passed: [50341422458](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422458), [50341422517](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422517), [50341422331](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422331), [50341422326](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422326), [50341422341](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422341), [50341422323](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422323), [50341422358](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/50341422358).

## Historical implementation evidence — 2026-12-17

**Status:** IMPLEMENTED / 24-of-24 discrete PG18 TAP tests SUCCESS on source head `7578cb1d358bb81f3f91f664eb8c3d020edc78c0` / **MERGE GATE STILL BLOCKED by PARTIAL F01–F24 items and independent review not recorded at this stage**. Passing 24 TAP checks does **not** mean every F01–F24 acceptance area is complete; several F cases are grouped, and several remain partial.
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
| F01 | Existing V1 random message read/write and idempotency | PASS (PG18 source-head 7578cb1; see the Dec 18 verification above) |
| F02 | Existing V1 direct message and list | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F03 | V2 random room old GET denied | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F04 | V2 random POST no plaintext/outbox/sequence | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F05 | V2 direct GET/POST denied | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F06 | V2 room SSE open denied | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F07 | Old already-open SSE revocation | PARTIAL: synthetic authorization/publish test PASS; multi-node and full race review outstanding |
| F08 | V1 bootstrap/queueStatus V2 marker filtered | PARTIAL: read-only bootstrap cutover concurrency not certified |
| F09 | Peer, connections and V2 relation metadata filtered | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F10 | Legacy vote/Keep on marked room rejected | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F11 | Legacy close on marked room rejected | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F12 | Block-first legacy write denied | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F13 | Legacy write-before-Block preservation + future denial | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F14 | Unblock common mutex, no room/connection resurrection | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F15 | V1 vote/close V2 mixed operations | PARTIAL: synthetic test, not full V2 SEND/Keep worker matrix |
| F16 | Cooperative admin account suspension while writer waits | PARTIAL: unknown external writers and non-cooperative admin paths not proven |
| F17 | Safety report intake without V2 history entitlement | PASS (PG18 source-head 7578cb1; final evidence-head CI pending); case access remains V2-07 |
| F18 | Old outbox never claims/sends V2 secure hint | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F19 | Guessed and marked ID error parity | PARTIAL: code/status tested, timing/oracle distribution not measured |
| F20 | Transaction rollback, no unauthorized mutation | PARTIAL: all three ordinary V1 send write stages covered; other transaction paths not certified |
| F21 | Independent mixed-operation lock/latency smoke sample | PARTIAL: no production throughput, p95/p99, deadlock stress |
| F22 | Legacy reconnect after marker cutover denied | PASS (PG18 source-head 7578cb1; final evidence-head CI pending) |
| F23 | SSE abort/revocation cleans subscriber | PARTIAL: aborting in-flight V1 POST not yet proven under full concurrency |
| F24 | Legacy QA identity preservation, checked-in migrations | PARTIAL: synthetic QA only; hosted migration drift/cutover independently gated |

## Reviewed source-head CI evidence — 2026-12-17

- Exact reviewed source SHA before this evidence-only revision: `7578cb1d358bb81f3f91f664eb8c3d020edc78c0`.
- New [PG18 V1 firewall workflow #49967121197](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967121197) completed **SUCCESS**, Node TAP **24 tests / 24 passed / 0 failed / 0 cancelled / 0 skipped**, covering grouped F01–F24 cases under the attested real 0001..0008 schema. An independent branch run [#49967115755](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967115755) also SUCCESS.
- Predecessor `B3c-2R3B-2A` trust-boundary run [#49967121257](https://github.com/rayadinaveen98-ship-it/bridge/actions/runs/49967121257) completed SUCCESS, including the updated safe TB-L01/TB-L02 checks rather than passing old unsafe reproductions.
- Previous implementation-head Foundation matching jobs passed after preserving old bootstrap semantics. At this source-head review, the remaining full PG16 integration and predecessor workflow statuses must be checked and recorded on the new **evidence-only final SHA** before a merge decision.
- No unsafe negative test was disabled, and no evidence here certifies production roles, host cutover, cross-worker scaling, timing-oracle parity or physical Android behavior.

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
2. Independently review remaining F07/F08/F15/F16/F19/F20/F21/F23/F24 gaps. If a new source/test path is necessary, request a revised allowlist instead of silently extending it.
3. Keep PR #69 draft/unmerged; Gate H HOLD; obtain new founder approval for any repository merge, production code gate, hosted data query or deployment.
