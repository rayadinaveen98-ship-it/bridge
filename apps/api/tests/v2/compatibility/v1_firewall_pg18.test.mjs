/**
 * B3c-2R3B-2B F01-F24 accepted/blocked evidence on disposable PG18 only.
 * The preexisting attested fixture verifies Docker cluster ID, PG18,
 * checked-in 0001..0008 checksums, and synthetic accounts before test DML.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {createPostgresService} from "../../../src/postgres.mjs";
import {createOutboxDispatcher} from "../../../src/outbox.mjs";
import {withActualPg18SignedProof,assertOnlyDisposablePg18}
  from "../privileges/b3c2r2_actual_schema_fixture.mjs";
import {subject} from "../identity/fixtures.mjs";
import {httpFirewallCases} from "./v1_firewall_http.test.mjs";
import {writerRaceCases} from "./v1_writer_races_pg18.test.mjs";

const URI="postgresql://bridge_privproof_admin:bridge_privproof_only@127.0.0.1:5432/bridge_privproof";
const ACK="bridge-b3c2r3b2b-v1-firewall-disposable-only";
const isDenied=e=>e?.code==="resource_unavailable"&&e?.status===404;
async function addRoom(db,people,kind="random",policy=null,role=null){
  const id=randomUUID();
  await db.query("INSERT INTO bridge_conversations(id,kind,state,policy_version,v2_session_role) "+
    "VALUES($1,$2,'open',$3,$4)",[id,kind,policy,role]);
  for(const person of people){
    await db.query("INSERT INTO bridge_conversation_participants(conversation_id,account_id) "+
      "VALUES($1,$2)",[id,person]);
  }
  return id;
}
async function setup(db,people){
  await db.query("INSERT INTO bridge_supported_languages(code,display_name,moderation_ready) "+
    "VALUES('en','English',true) ON CONFLICT(code) DO NOTHING");
  for(const id of [people.a,people.b,people.c]){
    await db.query("INSERT INTO bridge_profiles(account_id,pseudonym,avatar_key) "+
      "VALUES($1,$2,'default')",[id,"Tester"+id.slice(0,8)]);
  }
  // The fixture's AB/BC relations are V2-only, not visible from old V1 lists.
  await db.query("UPDATE bridge_connections SET policy_version='bridge-v2' "+
    "WHERE id=ANY($1::uuid[])",[[people.ab.connectionId,people.bc.connectionId]]);
  const legacyRandom=await addRoom(db,[people.a,people.b]);
  const legacySse=await addRoom(db,[people.a,people.b]);
  const legacyRace=await addRoom(db,[people.a,people.b]);
  const legacyDirect=await addRoom(db,[people.a,people.c],"connection");
  const pair=[people.a,people.c].sort();
  await db.query("INSERT INTO bridge_connections(member_low,member_high,source_conversation_id) "+
    "VALUES($1,$2,$3)",[pair[0],pair[1],legacyDirect]);
  const v2Random=await addRoom(db,[people.a,people.b],"random","bridge-v2","random");
  return {legacyRandom,legacySse,legacyRace,legacyDirect,v2Random,v2Direct:people.ab.roomId};
}
test("B3c-2R3B-2B: hard reject incorrect test ACK and remote DSN",()=>{
  assert.throws(()=>assertOnlyDisposablePg18({
    CI:"true",GITHUB_ACTIONS:"true",BRIDGE_B3C2R2_ACK:"bad",
    BRIDGE_B3C2R2_PG_MAJOR:"18",BRIDGE_B3C2R2_TEST_DATABASE_URL:URI
  }));
  assert.equal(process.env.BRIDGE_V1_FIREWALL_ACK,ACK);
  assert.equal(process.env.BRIDGE_B3C2R2_TEST_DATABASE_URL,URI);
  assert.equal(assertOnlyDisposablePg18(),URI);
});
test("F01-F24 V1 firewall under checked-in schema and real PostgreSQL 18",
  {timeout:125000},async t=>{
  if(process.env.BRIDGE_V1_FIREWALL_ACK!==ACK)throw Error("disposable-only ACK missing");
  await withActualPg18SignedProof(async({admin,people,schemaReceipt,keys})=>{
    assert.equal(schemaReceipt.tables,37);
    const pool=new pg.Pool({connectionString:URI,max:6,
      connectionTimeoutMillis:4000,statement_timeout:8000,query_timeout:12000,
      application_name:"bridge_v1_firewall_disposable_only"});
    const svc=createPostgresService(pool);
    const rooms=await setup(admin,people);
    try{
      await t.test("F01: existing V1 random POST/GET and idempotency unchanged",async()=>{
        const input={clientMessageId:randomUUID(),body:"SYNTHETIC_LEGACY_RANDOM"};
        const one=await svc.sendMessage(subject(people.a),rooms.legacyRandom,input);
        assert.equal(one.sequenceNumber,1);
        assert.equal((await svc.sendMessage(subject(people.a),rooms.legacyRandom,input)).id,one.id);
        assert.deepEqual((await svc.messages(subject(people.b),rooms.legacyRandom,0)).map(x=>x.body),
          [input.body]);
      });
      await t.test("F02: old V1 direct GET/POST and connection list remain usable",async()=>{
        const msg=await svc.sendMessage(subject(people.a),rooms.legacyDirect,
          {clientMessageId:randomUUID(),body:"SYNTHETIC_LEGACY_DIRECT"});
        assert.equal(msg.sequenceNumber,1);
        assert.equal((await svc.messages(subject(people.c),rooms.legacyDirect,0)).length,1);
        const list=await svc.connections(subject(people.a));
        assert.ok(list.some(x=>x.conversationId===rooms.legacyDirect));
        assert.ok(!list.some(x=>x.conversationId===rooms.v2Direct));
      });
      await t.test("F03/F05/F09: old V1 read, peer and connection metadata refuse V2 IDs",async()=>{
        for(const room of [rooms.v2Random,rooms.v2Direct]){
          await assert.rejects(svc.messages(subject(people.a),room,0),isDenied);
          await assert.rejects(svc.conversationPeer(subject(people.a),room),isDenied);
          await assert.rejects(svc.authorizeEvents(subject(people.a),room),isDenied);
        }
        const list=await svc.connections(subject(people.a));
        assert.ok(!list.some(x=>x.conversationId===rooms.v2Direct));
        assert.ok(!list.some(x=>x.conversationId===rooms.v2Random));
      });
      await t.test("F04/F05/F20: no plaintext/sequence/outbox side effect for V2 POST",async()=>{
        for(const room of [rooms.v2Random,rooms.v2Direct]){
          const before=await admin.query("SELECT next_message_sequence FROM bridge_conversations WHERE id=$1",[room]);
          const snapshot=await admin.query("SELECT count(*)::int n FROM bridge_messages WHERE conversation_id=$1",[room]);
          await assert.rejects(svc.sendMessage(subject(people.a),room,{
            clientMessageId:randomUUID(),body:"DENY_SYNTHETIC_PLAINTEXT"
          }),isDenied);
          const after=await admin.query("SELECT next_message_sequence FROM bridge_conversations WHERE id=$1",[room]);
          assert.equal(after.rows[0].next_message_sequence,before.rows[0].next_message_sequence);
          assert.equal((await admin.query("SELECT count(*)::int n FROM bridge_messages WHERE conversation_id=$1",[room])).rows[0].n,
            snapshot.rows[0].n);
          assert.equal((await admin.query("SELECT count(*)::int n FROM bridge_event_outbox WHERE conversation_id=$1",[room])).rows[0].n,0);
        }
      });
      await t.test("F08: ordinary V1 search survives reopen and clears after cancellation",async()=>{
        const requestId=randomUUID();
        const caller=subject(people.c);
        await admin.query("INSERT INTO bridge_match_queue(account_id,request_id,state,intention,expires_at) "+
          "VALUES($1,$2,'waiting','just_chat',clock_timestamp()+interval '2 minutes')",
          [people.c,requestId]);
        try{
          const before=await svc.bootstrap(caller);
          assert.equal(before.activeSearchRequestId,requestId);
          assert.equal(before.activeConversationId,null);
          assert.deepEqual(await svc.queueStatus(caller,requestId),{
            requestId,state:"waiting",conversationId:null
          });
          await svc.cancelQueue(caller,requestId);
          assert.equal((await svc.bootstrap(caller)).activeSearchRequestId,null);
          assert.deepEqual(await svc.queueStatus(caller,requestId),{
            requestId,state:"cancelled",conversationId:null
          });
        }finally{
          await admin.query("DELETE FROM bridge_match_queue WHERE account_id=$1 AND request_id=$2",
            [people.c,requestId]);
        }
      });
      await t.test("F08: an ordinary active V1 match reopens the same conversation",async()=>{
        const requestId=randomUUID();
        const members=[people.a,people.b].sort();
        const roomId=rooms.legacyRandom;
        const match=await admin.query(
          "INSERT INTO bridge_match_sessions(member_low,member_high,language_code,state,lease_expires_at) "+
          "VALUES($1,$2,'en','active',clock_timestamp()+interval '10 minutes') RETURNING id",members);
        const matchId=match.rows[0].id;
        try{
          await admin.query("UPDATE bridge_conversations SET match_session_id=$2 WHERE id=$1",
            [roomId,matchId]);
          for(const person of members)
            await admin.query("INSERT INTO bridge_active_match_slots(account_id,match_session_id) VALUES($1,$2)",
              [person,matchId]);
          await admin.query("INSERT INTO bridge_match_queue(account_id,request_id,state,intention,expires_at,match_session_id) "+
            "VALUES($1,$2,'reserved','just_chat',clock_timestamp()+interval '2 minutes',$3)",
            [people.a,requestId,matchId]);
          for(const person of members){
            const reopened=await svc.bootstrap(subject(person));
            assert.equal(reopened.activeConversationId,roomId);
            assert.equal(reopened.activeSearchRequestId,null);
          }
          assert.deepEqual(await svc.queueStatus(subject(people.a),requestId),{
            requestId,state:"connected",conversationId:roomId
          });
        }finally{
          await admin.query("DELETE FROM bridge_match_queue WHERE account_id=$1 AND request_id=$2",
            [people.a,requestId]);
          await admin.query("DELETE FROM bridge_active_match_slots WHERE match_session_id=$1",[matchId]);
          await admin.query("UPDATE bridge_conversations SET match_session_id=NULL WHERE id=$1 AND match_session_id=$2",
            [roomId,matchId]);
          await admin.query("DELETE FROM bridge_match_sessions WHERE id=$1",[matchId]);
        }
      });
      await t.test("F08: bootstrap and queueStatus suppress V2 match/room identifiers",async()=>{
        const requestId=randomUUID();
        const match=await admin.query(
          "INSERT INTO bridge_match_sessions(member_low,member_high,language_code,state,lease_expires_at) "+
          "VALUES($1,$2,'en','active',clock_timestamp()+interval '10 minutes') RETURNING id",
          [...[people.a,people.b].sort()]);
        await admin.query("UPDATE bridge_conversations SET match_session_id=$2 WHERE id=$1",
          [rooms.v2Random,match.rows[0].id]);
        for(const person of [people.a,people.b])
          await admin.query("INSERT INTO bridge_active_match_slots(account_id,match_session_id) VALUES($1,$2)",
            [person,match.rows[0].id]);
        await admin.query("INSERT INTO bridge_match_queue(account_id,request_id,state,intention,expires_at,match_session_id) "+
          "VALUES($1,$2,'reserved','just_chat',clock_timestamp()+interval '2 minutes',$3)",
          [people.a,requestId,match.rows[0].id]);
        const home=await svc.bootstrap(subject(people.a));
        assert.equal(home.activeConversationId,null);
        await assert.rejects(svc.queueStatus(subject(people.a),requestId),isDenied);
      });
      await t.test("F10/F11: old V1 Keep/close cannot change V2-marked room",async()=>{
        for(const room of [rooms.v2Random,rooms.v2Direct]){
          await assert.rejects(svc.castVote(subject(people.a),room,"accept"),isDenied);
          await assert.rejects(svc.closeConversation(subject(people.a),room),isDenied);
          const state=(await admin.query("SELECT state FROM bridge_conversations WHERE id=$1",[room])).rows[0].state;
          assert.equal(state,"open");
        }
      });
      await t.test("F17: reporter-owned case reference for V2 room survives without chat access",async()=>{
        const r=await svc.report(subject(people.a),{reportedAccountId:people.b,
          conversationId:rooms.v2Direct,category:"spam",details:"synthetic case"});
        assert.equal(r.state,"queued");
        assert.equal((await admin.query("SELECT count(*)::int n FROM bridge_reports WHERE id=$1",
          [r.reportId])).rows[0].n,1);
        await assert.rejects(svc.messages(subject(people.a),rooms.v2Direct,0),isDenied);
      });
      await t.test("F18: legacy outbox drain refuses V2-marked hint and preserves row",async()=>{
        const eventKey="test-v2-denied:"+randomUUID();
        await admin.query("INSERT INTO bridge_event_outbox(event_key,event_type,conversation_id,payload) "+
          "VALUES($1,'conversation.message.accepted',$2,$3::jsonb)",
          [eventKey,rooms.v2Random,JSON.stringify({messageId:randomUUID(),sequenceNumber:1})]);
        const delivered=[];
        const result=await createOutboxDispatcher(pool,async event=>{delivered.push(event);}).drainOnce(100);
        assert.ok(!delivered.some(event=>event.conversationId===rooms.v2Random));
        const row=(await admin.query("SELECT published_at,attempts FROM bridge_event_outbox WHERE event_key=$1",
          [eventKey])).rows[0];
        assert.equal(row.published_at,null);
        assert.equal(row.attempts,0);
        assert.ok(result.claimed>=1,"other legitimate V1 events may be delivered");
      });
      await t.test("F19: guessed UUID has exactly the same denial as V2 ID",async()=>{
        const missing=await svc.messages(subject(people.a),randomUUID(),0).catch(e=>e);
        const marked=await svc.messages(subject(people.a),rooms.v2Random,0).catch(e=>e);
        assert.equal(missing.status,404);
        assert.equal(missing.code,"resource_unavailable");
        assert.equal(missing.code,marked.code);
      });
      await httpFirewallCases(t,{admin,pool,svc,people,rooms,keys,isDenied});
      await writerRaceCases(t,{admin,pool,svc,people,rooms,isDenied});
      await t.test("F22: legacy reconnect cannot recover history after V2 marker cutover",async()=>{
        await admin.query("UPDATE bridge_conversations SET policy_version='bridge-v2',v2_session_role='random' "+
          "WHERE id=$1",[rooms.legacyRandom]);
        await assert.rejects(svc.messages(subject(people.b),rooms.legacyRandom,0),isDenied);
        await assert.rejects(svc.sendMessage(subject(people.a),rooms.legacyRandom,{
          clientMessageId:randomUUID(),body:"DENIED_RECONNECT"
        }),isDenied);
      });
      await t.test("F24: disposable migration receipts and original V1 rows intact",async()=>{
        assert.deepEqual(schemaReceipt.ledger,["0004","0005","0006","0007","0008"]);
        const msg=(await admin.query("SELECT body FROM bridge_messages WHERE conversation_id=$1 "+
          "ORDER BY sequence_number",[rooms.legacyRandom])).rows;
        assert.deepEqual(msg.map(m=>m.body),["SYNTHETIC_LEGACY_RANDOM"]);
      });
    }finally{await pool.end();}
  });
});
