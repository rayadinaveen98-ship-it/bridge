/**
 * B3c-2R3B-2B regression transition from the original TB-L01/TB-L02
 * vulnerabilities reproduced in PR #67. No unsafe outcome is counted PASS.
 * Disposable PG18, synthetic identities only; not a hosted certification.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {createPostgresService} from "../../../src/postgres.mjs";
import {subject} from "../identity/fixtures.mjs";

const URI="postgresql://bridge_privproof_admin:bridge_privproof_only@127.0.0.1:5432/bridge_privproof";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

export async function legacyWriterChecks(t,lab){
  const {admin,people}=lab;
  const pool=new pg.Pool({connectionString:URI,max:3,connectionTimeoutMillis:4000,
    statement_timeout:8000,query_timeout:12000,
    application_name:"b3c2r3b2b_synthetic_v1_regression"});
  const legacy=createPostgresService(pool);
  try{
    await t.test("TB-L01: V1 POST to V2-marked direct room fails closed without plaintext/outbox",async()=>{
      const before=(await admin.query("SELECT next_message_sequence FROM bridge_conversations "+
        "WHERE id=$1",[people.ab.roomId])).rows[0].next_message_sequence;
      const body="SYNTHETIC_DENIED_"+randomUUID();
      await assert.rejects(legacy.sendMessage(subject(people.a),people.ab.roomId,{
        body,clientMessageId:randomUUID()
      }),e=>e.code==="resource_unavailable"&&e.status===404);
      const q=await admin.query("SELECT count(*)::int n FROM bridge_messages "+
        "WHERE conversation_id=$1 AND body=$2",[people.ab.roomId,body]);
      assert.equal(q.rows[0].n,0);
      const outbox=await admin.query("SELECT count(*)::int n FROM bridge_event_outbox "+
        "WHERE conversation_id=$1",[people.ab.roomId]);
      assert.equal(outbox.rows[0].n,0);
      const after=(await admin.query("SELECT next_message_sequence FROM bridge_conversations "+
        "WHERE id=$1",[people.ab.roomId])).rows[0].next_message_sequence;
      assert.equal(after,before);
    });
    await t.test("TB-L02: V1 Unblock waits behind actual V2 mutex and never resurrects a room",async()=>{
      await admin.query("INSERT INTO bridge_blocks(blocker_id,blocked_id) "+
        "VALUES($1,$2)",[people.a,people.b]);
      await admin.query("BEGIN");
      let pending,settled=false,failed;
      try{
        await admin.query("SELECT pg_advisory_xact_lock(714411)");
        pending=legacy.unblock(subject(people.a),people.b)
          .then(()=>{settled=true;},error=>{failed=error;settled=true;});
        await sleep(180);
        assert.equal(settled,false,
          "Unblock must not commit while shared V2 authorization lock is held");
        const before=await admin.query("SELECT count(*)::int n FROM bridge_blocks "+
          "WHERE blocker_id=$1 AND blocked_id=$2",[people.a,people.b]);
        assert.equal(before.rows[0].n,1);
      }finally{await admin.query("ROLLBACK");}
      if(pending)await pending;
      if(failed)throw failed;
      assert.equal(settled,true);
      const after=await admin.query("SELECT count(*)::int n FROM bridge_blocks "+
        "WHERE blocker_id=$1 AND blocked_id=$2",[people.a,people.b]);
      assert.equal(after.rows[0].n,0);
      const room=await admin.query("SELECT kind,state,policy_version FROM bridge_conversations "+
        "WHERE id=$1",[people.ab.roomId]);
      assert.equal(room.rows[0].policy_version,"bridge-v2");
      assert.equal(room.rows[0].state,"open",
        "Unblock itself must not mutate or resurrect a conversation");
    });
    await t.test("TB-L03: LAB regression does not certify F01-F24 or hosted Gate H",()=>{
      assert.ok(people.ab.roomId);
      assert.ok(people.bc.roomId);
    });
  }finally{await pool.end();}
}
