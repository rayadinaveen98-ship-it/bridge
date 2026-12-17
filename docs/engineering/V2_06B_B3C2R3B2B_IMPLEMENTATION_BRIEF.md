# Bridge B3c-2R3B-2B — V1 privacy firewall and compatible writer protocol

**Decision status: RE-SCOPE REQUIRED / DOCUMENTATION ONLY / SOURCE IMPLEMENTATION PAUSED.** The founder authorized continuation from the proposed fifteen-file brief on 2026-12-17; source review uncovered an unavoidable predecessor-CI test conflict requiring one additional path. No source implementation or merge is claimed or authorized beyond the original fifteen files.
**Prepared:** 2026-12-16. **Verified repository baseline:** `main@11263c59a0fcf6231ef2f82186f49dfac7051d53` following founder-approved repository-only PR #67 merge. **Hosted Gate H: HOLD_V2.**
**Sources:** `V2_06B_B3C2R3B2_V1_COMPATIBILITY_MATRIX.md`, `V2_06B_B3C2R3B2_TRUST_BOUNDARY_DESIGN.md`, `V2_06B_B3C2R3B2_IMPLEMENTATION_BRIEF.md`, `V2_06B_B3C2R3B2A_EVIDENCE.md`, and reviewed `apps/api/src/{postgres,http,live,outbox,start,cloud_qa}.mjs`.

## 1. Outcome and hard boundaries

This is **a scoped review proposal for a future code pull request**, not implementation approval. Bridge's older V1 HTTP and PostgreSQL repository must never expose or change a V2-marked room through GET/POST/SSE/bootstrap/peer/queue/connection/Keep/close paths. Prevent V1 plaintext `bridge_messages` INSERT and outbox/sequence side effects for V2 conversations. Preserve original V1 QA when its policy markers are NULL/legacy and its current eligibility rules permit the operation.

The original V1 `block` must remain a working safety action, while `unblock` must serialize with V2 revocation checks and must **never** reopen ended connections, reopen closed chats, recover past chat history, reissue unread or clear safety evidence. Reports must remain safely receivable with separate-purpose evidence authorization, not general V2 history access.

No V2 feature activation, user migration, paid provider, hosted query/deployment, SQL migration execution, application source outside the exact scope, Android changes or credential access. PR #63 remains stale/unmerged and is not part of this scope. Original checked-in SQL migrations `0001..0008` stay immutable. A future hosted schema-version/role readiness review is an entirely separate approval.

## 2. Code-backed current gaps motivating this stage

- `postgres.participants` reads a room with `FOR UPDATE` but does not check `policy_version` or `v2_session_role` before metadata/other-member checks. `messages` and `sendMessage` use it; `sendMessage` can write plaintext, advance sequence and create a V1 outbox entry on a V2-marked room.
- `bootstrap` and `queueStatus` can return conversation identifiers without a V1/V2 marker exclusion; `conversationPeer`, `connections`, `castVote` and `closeConversation` do not enforce one consistently.
- `authorizeEvents` delegates to `participants`. `live.open` authorizes before SSE headers; heartbeat/publish reauthorize, but do not have V2 marker exclusion today.
- `postgres.block` acquires advisory mutex 714411 before shared state changes. `postgres.unblock` uses independent `pool.query DELETE` and does not hold that mutex. Other V1 room-first writers/reads can conflict with a V2 global-first guard; blindly inserting a mutex can create lock inversion.
- `outbox` drains and delivers V1 `conversation.message.accepted` hints; a V2-marked conversation must not reach the V1 notification path. `start.mjs` still wires only V1 HTTP/one QA pool; no V2 hosted route is enabled. This is a repository risk, **not a claimed hosted breach**.
- PR #67's 28 passing PG18 TAP checks are an offline trust-feasibility laboratory, with TB-L01 plaintext-write and TB-L02 uncoordinated-unblock as **expected unsafe reproductions**. They do not prove a V1 firewall or production issuer.

## 2A. Scope-review blocker found before source edits (2026-12-17)

Review of checked-in `apps/api/tests/v2/trust_boundary/legacy_writer_races.test.mjs` on `main@11263c59` shows `TB-L01` expressly **passes if** `legacy.sendMessage(...V2-marked room...)` succeeds and plaintext is inserted, and `TB-L02` expressly **passes if** `legacy.unblock` commits while another PG18 connection holds advisory mutex `714411`. These were correct adversarial *reproductions* for phase -2A, but become **obsolete success assertions after -2B fixes both vulnerabilities**.

The approved fifteen-file proposal omitted this predecessor-test path. Because `apps/api/package.json` is in the proposed scope, the existing `.github/workflows/bridge-trust-boundary-pg18.yml` must run and will detect the changed behavior as failures. Silencing the suite, selectively using unsafe old code in CI or carrying an intentional product bypass violates the test discipline and security gates.

**Disposition: HARD STOP for source implementation until revised sixteen-file allowlist is approved.** The fix must make both old unsafe assertions become genuine deny/lock assertions, retain the earlier reproduction history in PR #67 evidence, preserve the new F01–F24 independent firewall tests, and rerun *all* predecessor workflows on the final source PR head. No source code, tests or production/hosted services were changed to work around this conflict. `apps/api/tests/postgres.test.mjs` mock regressions may be encountered later; if changing that file becomes necessary, STOP for another revised allowlist rather than touching it unapproved.

## 3. Revised EXACT sixteen-file code allowlist — new founder approval required for extra test path

**Five proposed application paths (no other runtime modules):**
1. **NEW** `apps/api/src/v2/v1_firewall.mjs` — small fixed policy/marker classifier and uniform fail-closed denial contract; no dynamic SQL, alternate user credential or V2 activation.
2. **MODIFY** `apps/api/src/postgres.mjs` — transaction-local V1/V2 marker guards before idempotency lookup, plaintext read/write, metadata return and mutation; reconcile Block/unblock, queue/bootstrap, peer/connections, Keep/close, participant/status checks. Enforce lock ordering and bounded lock waits, preserving the pre-existing V1 behavior and safety report intake.
3. **MODIFY** `apps/api/src/http.mjs` — consistent privacy-denied response/error handling on legacy routes, with no extra existence, peer, policy or Block oracle. Do not add V2 endpoints, flags or public account creation.
4. **MODIFY** `apps/api/src/live.mjs` — safe closure and publish/heartbeat authorization for old-client SSE, including already-open streams and unsubscribe/abort behavior. Never emit V2 event hints.
5. **MODIFY** `apps/api/src/outbox.mjs` — guard V1 event publishing against V2-marked resources, keep payload-free/idempotent V1 delivery and retry integrity. No direct reading or decryption of V2 content.

**Seven focused regression/test paths:**
6. **NEW** `apps/api/tests/v2/compatibility/v1_firewall_pg18.test.mjs` — attested disposable PG18, migrations 0001..0008, F01-F05/F08-F11/F17/F19/F20/F22/F24, direct repository bypass attempts, unchanged V1 QA behavior and count/digest preservation.
7. **NEW** `apps/api/tests/v2/compatibility/v1_firewall_http.test.mjs` — authenticated old HTTP routes and uniform errors, V1 SSE open/ready/heartbeat/publish/reconnect/abort, F06/F07/F09/F17/F19/F23, no V2 IDs or hint oracles.
8. **NEW** `apps/api/tests/v2/compatibility/v1_writer_races_pg18.test.mjs` — two independent PostgreSQL workers, both operation orderings for Block/unblock/Keep/close/account/participant and V2 guard, F12-F16/F20/F21; bounded waits and deadlock/rollback probes. **Do not count synthetic cooperative writers as a live V2 race certification.**
9. **MODIFY** `apps/api/tests/postgres.integration.test.mjs` — preserve existing V1 transaction, queue, Keep, Block/unblock, message sequencing/idempotency, report, and outbox behavior under disposable PG.
10. **MODIFY** `apps/api/tests/live-http.test.mjs` — extend existing V1 SSE authentication, reauthorization and safe close regressions.
11. **MODIFY** `apps/api/tests/outbox.test.mjs` — event segregation, lease/retry and payload-free publication tests.

**Four verification/evidence paths:**
12. **MODIFY** `apps/api/tests/cloud-qa.integration.test.mjs` — synthetic disposable QA account provisioning/startup compatibility and F24; never touch actual QA accounts.
13. **MODIFY** `apps/api/package.json` — append one named `test:v2:v1-firewall:pg18` command; retain every existing test command.
14. **NEW** `.github/workflows/bridge-v1-firewall-pg18.yml` — disposable `postgres:18` real checked-in schema, independent clients, fixed localhost-only DB credentials and fail-closed ACK; no hosted secrets/deploy.
15. **NEW** `docs/engineering/V2_06B_B3C2R3B2B_EVIDENCE.md` — final-head CI and TAP, explicit F01-F24 row results, negative tests, before/after row counts/digests, lock/timeout evidence and unresolved holds.

**Required sixteenth path — replaces a historical unsafe assertion with a new regression:**
16. **MODIFY** `apps/api/tests/v2/trust_boundary/legacy_writer_races.test.mjs` — preserve original TB-L01/TB-L02 exploit reproduction **as historical verified evidence**, but reverse the present-day assertions so a V2-marked POST must be denied without plaintext or outbox effects and V1 `unblock` must be blocked behind the shared transaction mutex (both independent real DB sessions). Preserve TB-L03 scope disclosure. This path is required because the existing `bridge-trust-boundary-pg18.yml` workflow is triggered by the proposed `apps/api/package.json` change and **would otherwise fail when the vulnerabilities are fixed**. Do not skip that workflow, add a test-only bypass flag, or keep old unsafe acceptance criteria green.

**Do not silently add `start.mjs`, `cloud_qa.mjs`, `apps/api/tests/postgres.test.mjs`, database migrations, Android code, hosted workflows, schema/role changes, provider keys, secrets or billing.** If any are genuinely required, STOP, explain why and seek a revised exact scope before editing.

## 4. Test-first sequencing / acceptance mapping

| Tests | Independent acceptance checkpoint |
|---|---|
| F01-F02 | Pre-existing V1 random/direct QA reads/writes and message/replay preserved |
| F03-F05 | V2-marked random/direct legacy GET/POST uniformly denied without plaintext, sequence or outbox side effects |
| F06-F07 | Legacy SSE cannot open/retain/receive unauthorized V2 room hints after membership/Block/expiry revocation |
| F08-F09 | Bootstrap/queueStatus/peer/connection listing never reveal V2 identifiers or profile existence |
| F10-F11 | Old Keep/vote/close cannot convert or modify V2-marked rooms |
| F12-F16 | Real same-database concurrent V1/V2 authorization writers fail closed; both race orders/rollback covered |
| F17-F18 | Safety case intake preserved; outbox publisher rejects V2 hints and never contains plaintext |
| F19-F20 | Uniform missing/fake/marked denial and atomic no-side-effect rollback |
| F21 | Independent multiworker lock contention, bounded waits/retry/deadlock results recorded; no invented SLO |
| F22-F23 | V1 reconnect after marker cutover and request/SSE abort cannot leak or persist unauthorized state |
| F24 | Synthetic QA startup provisioning and version-drift fail closed, preserving previous V1 QA identities |

**Required red/green discipline:** Add a controlled failing test for TB-L01 plaintext V2 write and TB-L02 unblock race (plus F01-F24), reproduce before changes, then demonstrate that those unsafe tests now reject while original V1 QA behavior still passes. Tests that merely assert *the bad path remains possible* must never be relabelled fixed. No missing F-case may be silently marked passed.

**Lock protocol review before code:** Document and test a single order across advisory mutex, account, connection, room, participant and queue locks. The first available implementation may use mutex 714411 as a conservative compatibility fence, but must measure serialization, avoid room-first/global-first inversion, avoid unbounded waits and decline to claim production scalability. After lock waiting, re-evaluate current eligibility and JWT expiry as applicable before any commit or SSE notification.

**Privacy and safety:** Error shape/status/publish and timed response classes should not disclose V2 existence, peer membership, or Block state. Keep reporting available without granting ordinary V2 message access. A V1 client must not regain old transcript/history after any conversion/Block/unblock. Old V1 data must not be copied to V2 or deleted.

## 5. Gates, STOP conditions, and proof obligations

Before **implementation PR:** the founder must explicitly authorize the **revised sixteen-file allowlist**, including the historical negative-control test-path conversion. The previous general `continue` authorized preparation under the old fifteen-file proposal but is **not** permission to edit an unlisted sixteenth file. Freeze a physical R0 QA behavior ledger and a disposable PG baseline. Confirm all original paths exist and test approach can run without real hosted credentials. No UI redesign or paid services.

Before **repository merge:** separate founder approval; exact-file diff, no SQL migration/source drift, all F01-F24 individually classified and passing (or gate BLOCKED), the complete existing V1/Cloud QA/Flutter-independent API regression suite, all six predecessor post-PR#67 workflow families, new PG18 CI on exact final HEAD and clean fixture teardown. Document tail-latency/deadlock/race outcomes; no security signoff from synthetic JWT/provider tests alone.

**Hard STOP:** any old-client V2 read/write/convert/SSE peer leak, any V1 QA regression or data-digest mismatch, unsafe plaintext/outbox or missing security report, lock inversion/unbounded wait, a forged user identity, non-disposable DSN, missing final-head CI, or unexplained extra file. If F01-F24 cannot fit the proposal, request an amended brief; never work around the failure by weakening tests.

**Gate H remains HOLD:** production actor-to-SQL issuer, nonowner/RLS grants, independent key custody, hosted schema compatibility, migration/rollback, safe-report evidence, moderation/age assurance, operational testing and Android V2 are separate B3c-2R3B-2C/-2D, B3c-3 and V2-07..15 approvals. PR #67 was offline-only; this brief does not authorize any Neon query, Render deployment or V2 route activation. Final 138-case V2-16 *What If?* remains last.

## 6. Recommended next decision

Review this amended brief and, if acceptable, explicitly **approve B3c-2R3B-2B implementation limited to these sixteen files on an isolated PR, using synthetic identities and disposable PostgreSQL 18, with no hosted changes or merge until final evidence review.** If the source audit exposes a need for another runtime file (e.g. `start.mjs`), hold and re-scope rather than quietly widening authority.
