/**
 * B3c-2R3B-2B mixed-operation concurrency checks on independently logged-in
 * PostgreSQL 18 sessions. No hosted worker/issuer/Android claims.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createPostgresService} from "../../../src/postgres.mjs";
import {subject} from "../identity/fixtures.mjs";

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const snapshotMessageState=async(admin,room)=> (await admin.query(
  "SELECT next_message_sequence::int AS sequence, "+
  "(SELECT count(*)::int FROM bridge_messages WHERE conversation_id=$1) AS messages, "+
  "(SELECT count(*)::int FROM bridge_event_outbox WHERE conversation_id=$1) AS events "+
  "FROM bridge_conversations WHERE id=$1",[room])).rows[0];

export async function writerRaceCases(t,{admin,pool,svc,people,rooms,isDenied}){
  await t.test("F13: V1 send commits first, subsequent Block closes access but preserves safety evidence",async()=>{
    const msg=await svc.sendMessage(subject(people.a),rooms.legacyRace,{
      clientMessageId:randomUUID(),body:"SYNTHETIC_BEFORE_BLOCK"});
    assert.equal(msg.sequenceNumber,1);
    await svc.block(subject(people.a),people.b);
    const r=(await admin.query("SELECT body FROM bridge_messages WHERE id=$1",[msg.id])).rows[0];
    assert.equal(r.body,"SYNTHETIC_BEFORE_BLOCK");
    const room=(await admin.query("SELECT state FROM bridge_conversations WHERE id=$1",
      [rooms.legacyRace])).rows[0];
    assert.equal(room.state,"closed");
  });
  await t.test("F12: Block committed first denies new V1 write and outbox",async()=>{
    await assert.rejects(svc.sendMessage(subject(people.b),rooms.legacyRace,{
      clientMessageId:randomUUID(),body:"SYNTHETIC_AFTER_BLOCK"
    }),e=>["blocked","conversation_closed","resource_unavailable"].includes(e.code));
    const unauthorized=await admin.query("SELECT count(*)::int n FROM bridge_messages "+
      "WHERE conversation_id=$1 AND body=$2",
      [rooms.legacyRace,"SYNTHETIC_AFTER_BLOCK"]);
    assert.equal(unauthorized.rows[0].n,0);
  });
  await t.test("F14/F20: Unblock waits behind mutex; cannot resurrect ended room/connection",async()=>{
    await admin.query("BEGIN");
    let pending,settled=false,failed;
    try{
      await admin.query("SELECT pg_advisory_xact_lock(714411)");
      pending=svc.unblock(subject(people.a),people.b)
        .then(()=>{settled=true;},e=>{settled=true;failed=e;});
      await sleep(150);
      assert.equal(settled,false);
      assert.equal((await admin.query(
        "SELECT count(*)::int n FROM bridge_blocks WHERE blocker_id=$1 AND blocked_id=$2",
        [people.a,people.b])).rows[0].n,1);
    }finally{await admin.query("ROLLBACK");}
    if(pending)await pending;
    if(failed)throw failed;
    assert.equal(settled,true);
    const state=(await admin.query("SELECT state FROM bridge_conversations WHERE id=$1",
      [rooms.legacyRace])).rows[0].state;
    assert.equal(state,"closed");
    await assert.rejects(svc.messages(subject(people.a),rooms.legacyRace,0),
      e=>e.code==="conversation_closed");
  });
  await t.test("F15: V1 Keep and Close cannot race into V2-only direct/random room",async()=>{
    const outcomes=await Promise.allSettled([
      svc.castVote(subject(people.a),rooms.v2Random,"accept"),
      svc.closeConversation(subject(people.a),rooms.v2Random)
    ]);
    assert.equal(outcomes.length,2);
    for(const x of outcomes){
      assert.equal(x.status,"rejected");
      assert.equal(isDenied(x.reason),true);
    }
    assert.equal((await admin.query("SELECT state FROM bridge_conversations WHERE id=$1",
      [rooms.v2Random])).rows[0].state,"closed",
      "Block may close this V2 room; legacy operations must not reopen it");
  });
  await t.test("F16: authorized writer waits for cooperative account revocation and rechecks state",async()=>{
    await admin.query("BEGIN");
    let pending;
    try{
      await admin.query("SELECT pg_advisory_xact_lock(714411)");
      await admin.query("UPDATE bridge_accounts SET status='suspended' WHERE id=$1",[people.c]);
      pending=svc.sendMessage(subject(people.a),rooms.legacyDirect,{
        clientMessageId:randomUUID(),body:"SYNTHETIC_SUSPENDED_DENIAL"
      }).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
      await sleep(120);
      await admin.query("COMMIT");
      const result=await pending;
      assert.equal(result.ok,false);
      assert.equal(result.code,"recipient_unavailable");
      assert.equal((await admin.query("SELECT count(*)::int n FROM bridge_messages "+
        "WHERE conversation_id=$1 AND body=$2",
        [rooms.legacyDirect,"SYNTHETIC_SUSPENDED_DENIAL"])).rows[0].n,0);
    }catch(e){
      try{await admin.query("ROLLBACK");}catch{}
      throw e;
    }finally{
      if(pending)await pending.catch(()=>{});
      await admin.query("UPDATE bridge_accounts SET status='active' WHERE id=$1",[people.c]);
    }
  });
  await t.test("F20/F21: a timed-out V1 write leaves no changes and retries exactly once",async()=>{
    const room=rooms.legacyDirect;
    const input={clientMessageId:randomUUID(),body:"SYNTHETIC_V1_RETRY"};
    const snapshot=()=>snapshotMessageState(admin,room);
    const before=await snapshot();
    await admin.query("BEGIN");
    try{
      await admin.query("SELECT pg_advisory_xact_lock(714411)");
      const started=performance.now();
      await assert.rejects(svc.sendMessage(subject(people.a),room,input),
        e=>e.code==="55P03");
      assert.ok(performance.now()-started<6500,"lock wait must be bounded");
      assert.deepEqual(await snapshot(),before);
    }finally{await admin.query("ROLLBACK");}
    const accepted=await svc.sendMessage(subject(people.a),room,input);
    const duplicate=await svc.sendMessage(subject(people.a),room,input);
    assert.equal(duplicate.id,accepted.id);
    assert.equal(accepted.sequenceNumber,before.sequence);
    assert.deepEqual(await snapshot(),{
      sequence:before.sequence+1,messages:before.messages+1,events:before.events+1
    });
  });
  for(const [stage,prefix] of [
    ["message insert","INSERT INTO bridge_messages("],
    ["sequence advance","UPDATE bridge_conversations SET next_message_sequence="],
    ["notification insert","INSERT INTO bridge_event_outbox("]
  ]){
    await t.test(`F20: interruption after ${stage} rolls back an ordinary V1 send`,async()=>{
      const room=rooms.legacyDirect;
      const input={clientMessageId:randomUUID(),body:`SYNTHETIC_V1_TRANSACTION_${stage}`};
      const before=await snapshotMessageState(admin,room);
      const fault=new Error("synthetic transaction interruption");
      let observed=false;
      // Fail only this test's connection, after the selected write but before commit.
      // Actual writes and rollback still execute in disposable PostgreSQL.
      const interruptedPool={
        query:(...args)=>pool.query(...args),
        async connect(){
          const c=await pool.connect();
          return {
            async query(sql,...args){
              const result=await c.query(sql,...args);
              if(typeof sql==="string"&&sql.startsWith(prefix)){
                observed=true;
                assert.equal(result.rowCount,1);
                throw fault;
              }
              return result;
            },
            release:()=>c.release()
          };
        }
      };
      const interrupted=createPostgresService(interruptedPool);
      await assert.rejects(interrupted.sendMessage(subject(people.a),room,input),e=>e===fault);
      assert.equal(observed,true);
      assert.deepEqual(await snapshotMessageState(admin,room),before);
      const accepted=await svc.sendMessage(subject(people.a),room,input);
      assert.equal(accepted.sequenceNumber,before.sequence);
      assert.equal((await svc.sendMessage(subject(people.a),room,input)).id,accepted.id);
      assert.deepEqual(await snapshotMessageState(admin,room),{
        sequence:before.sequence+1,messages:before.messages+1,events:before.events+1
      });
    });
  }
  await t.test("F21: independent V1 workers serialize without deadlock; synthetic latency sampled",async()=>{
    const started=Date.now();
    const operations=[
      svc.sendMessage(subject(people.a),rooms.legacyDirect,{
        clientMessageId:randomUUID(),body:"RACE_WORKER_1"}),
      svc.sendMessage(subject(people.c),rooms.legacyDirect,{
        clientMessageId:randomUUID(),body:"RACE_WORKER_2"}),
      svc.messages(subject(people.a),rooms.legacyDirect,0)
    ];
    const settled=await Promise.allSettled(operations);
    assert.equal(settled.filter(x=>x.status==="rejected").length,0);
    const elapsed=Date.now()-started;
    assert.ok(elapsed<5000,"no worker may hang indefinitely");
    // This is a disposable single-cluster smoke check, NOT throughput certification.
  });
  await t.test("F21: ordinary paired sends preserve sequence and delivery records",async t=>{
    const room=rooms.legacyDirect;
    const baseline=await snapshotMessageState(admin,room);
    const durations=[],sequences=[],ids=new Set();
    const batches=6;
    const started=performance.now();
    for(let i=0;i<batches;i++){
      const accepted=await Promise.all([people.a,people.c].map(async person=>{
        const t0=performance.now();
        const message=await svc.sendMessage(subject(person),room,{
          clientMessageId:randomUUID(),body:"SYNTHETIC_PAIRED_SEND"});
        durations.push(performance.now()-t0);
        return message;
      }));
      for(const message of accepted){
        ids.add(message.id);
        sequences.push(message.sequenceNumber);
      }
    }
    const count=batches*2;
    assert.equal(ids.size,count);
    assert.deepEqual(sequences.sort((a,b)=>a-b),
      Array.from({length:count},(_,i)=>baseline.sequence+i));
    assert.deepEqual(await snapshotMessageState(admin,room),{
      sequence:baseline.sequence+count,messages:baseline.messages+count,events:baseline.events+count
    });
    const sorted=durations.sort((a,b)=>a-b);
    const median=(sorted[count/2-1]+sorted[count/2])/2;
    t.diagnostic(`F21 disposable same-room baseline: sends=${count} concurrency=2 elapsedMs=${(performance.now()-started).toFixed(1)} medianMs=${median.toFixed(1)} maxMs=${sorted.at(-1).toFixed(1)}`);
    // CI runner timings include pool/SQL overhead, not isolated lock time or production throughput.
  });
}
