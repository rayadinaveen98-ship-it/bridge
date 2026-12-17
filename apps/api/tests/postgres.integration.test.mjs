import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createPostgresService } from "../src/postgres.mjs";
import { createOutboxDispatcher } from "../src/outbox.mjs";
import { ApiError } from "../src/auth.mjs";
import { createLiveHub } from "../src/live.mjs";
import { EventEmitter } from "node:events";

/** Only runs in an explicitly isolated database. Migration must be applied first. */
test("real PostgreSQL: matchmaking, durable messaging, votes and block", {
  skip: !process.env.BRIDGE_TEST_DATABASE_URL
}, async () => {
  const dbUrl = new URL(process.env.BRIDGE_TEST_DATABASE_URL);
  if (dbUrl.pathname !== "/bridge_test" ||
      !["127.0.0.1", "localhost", "::1"].includes(dbUrl.hostname)) {
    throw new Error("Refusing to run destructive integration test outside loopback bridge_test database");
  }
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.BRIDGE_TEST_DATABASE_URL, max: 6 });
  const a = { id: randomUUID(), subject: "test|a|" + randomUUID() };
  const b = { id: randomUUID(), subject: "test|b|" + randomUUID() };
  const c = { id: randomUUID(), subject: "test|c|" + randomUUID() };
  const ids = [a,b,c];
  try {
    await pool.query(
      "INSERT INTO bridge_supported_languages(code,display_name,moderation_ready) " +
      "VALUES('en','English',true) ON CONFLICT(code) DO UPDATE SET moderation_ready=true");
    await pool.query(
      "INSERT INTO bridge_supported_languages(code,display_name,moderation_ready) " +
      "VALUES('zz','Unmoderated',false) ON CONFLICT(code) DO UPDATE SET moderation_ready=false");
    for(const x of ids) {
      await pool.query(
        "INSERT INTO bridge_accounts(id,auth_subject,status,age_verified_at,safety_eligible) " +
        "VALUES($1,$2,'active',now(),true)",[x.id,x.subject]);
      await pool.query(
        "INSERT INTO bridge_profiles(account_id,pseudonym,avatar_key) VALUES($1,$2,'moon')",
        [x.id,"User" + x.id.slice(0,8)]);
    }
    const service=createPostgresService(pool);
    for(const x of ids) await service.setPreferences(x.subject,{
      languageCodes:["en"],intention:"just_chat",interests:["cinema"],topic:null
    });
    await assert.rejects(service.setPreferences(c.subject,{
      languageCodes:["zz"],intention:"just_chat",interests:[],topic:null
    }),e=>e instanceof ApiError&&e.status===422);

    const searchA=randomUUID(),searchB=randomUUID();
    const qa=await service.enqueue(a.subject,{topic:"cinema",idempotencyKey:searchA});
    assert.equal(qa.state,"waiting");
    assert.equal((await service.bootstrap(a.subject)).activeSearchRequestId,searchA);
    assert.equal((await service.bootstrap(b.subject)).activeSearchRequestId,null);
    const qb=await service.enqueue(b.subject,{topic:"cinema",idempotencyKey:searchB});
    assert.equal(qb.state,"connected");
    const qaNow=await service.queueStatus(a.subject,searchA);
    assert.equal(qaNow.state,"connected");
    const conversationId=qb.conversationId;
    assert.equal(conversationId,qaNow.conversationId);
    assert.ok(conversationId);
    // Both participants can recover the active room after their in-memory
    // mobile session is lost. An outsider cannot discover the room via bootstrap.
    assert.equal((await service.bootstrap(a.subject)).activeConversationId,conversationId);
    assert.equal((await service.bootstrap(b.subject)).activeConversationId,conversationId);
    assert.equal((await service.bootstrap(a.subject)).activeSearchRequestId,null);
    assert.equal((await service.bootstrap(b.subject)).activeSearchRequestId,null);
    assert.equal((await service.conversationPeer(a.subject,conversationId)).conversationKind,"random");
    assert.equal((await service.bootstrap(c.subject)).activeConversationId,null);
    // The initial reservation lease is NOT an active conversation timeout.
    // An expired lease must never silently erase a legitimate open chat.
    await pool.query(
      "UPDATE bridge_match_sessions SET reserved_at=now()-interval '10 minutes', " +
      "lease_expires_at=now()-interval '9 minutes' " +
      "WHERE id=(SELECT match_session_id FROM bridge_conversations WHERE id=$1)",
      [conversationId]);
    assert.equal((await service.bootstrap(a.subject)).activeConversationId,conversationId);
    assert.equal((await service.bootstrap(b.subject)).activeConversationId,conversationId);

    await assert.rejects(service.enqueue(a.subject,{topic:null,idempotencyKey:randomUUID()}),
      e=>e instanceof ApiError&&e.status===409);
    await assert.rejects(service.messages(c.subject,conversationId,0),
      e=>e instanceof ApiError&&e.status===404);

    const keyA=randomUUID();
    const first=await service.sendMessage(a.subject,conversationId,{
      clientMessageId:keyA,body:"Hello there"
    });
    assert.equal(first.sequenceNumber,1);
    const outboxOne=await pool.query(
      "SELECT event_key,payload,published_at FROM bridge_event_outbox WHERE event_key=$1",
      ["message:"+first.id]);
    assert.equal(outboxOne.rows.length,1);
    assert.equal(outboxOne.rows[0].payload.messageId,first.id);
    assert.equal(outboxOne.rows[0].payload.sequenceNumber,1);
    assert.equal(outboxOne.rows[0].payload.body,undefined);
    const again=await service.sendMessage(a.subject,conversationId,{
      clientMessageId:keyA,body:"Hello there"
    });
    assert.equal(again.id,first.id);
    const replayCount=await pool.query(
      "SELECT count(*)::int AS total FROM bridge_event_outbox WHERE event_key=$1",
      ["message:"+first.id]);
    assert.equal(replayCount.rows[0].total,1);
    await assert.rejects(service.sendMessage(a.subject,conversationId,{
      clientMessageId:keyA,body:"tampered retry"
    }),e=>e instanceof ApiError&&e.status===409);
    const concurrent=await Promise.all([
      service.sendMessage(a.subject,conversationId,{clientMessageId:randomUUID(),body:"A2"}),
      service.sendMessage(b.subject,conversationId,{clientMessageId:randomUUID(),body:"B2"})
    ]);
    assert.deepEqual(concurrent.map(x=>x.sequenceNumber).sort((x,y)=>x-y),[2,3]);
    const messages=await service.messages(a.subject,conversationId,0);
    assert.deepEqual(messages.map(x=>x.sequenceNumber),[1,2,3]);

    // Real SQL authorization + two distinct notification subscribers.
    const hub=createLiveHub();
    function testStream() {
      const req=new EventEmitter(),res=new EventEmitter(),frames=[];
      res.writableEnded=false;res.destroyed=false;
      res.writeHead=()=>res;
      res.write=chunk=>{frames.push(chunk);return true;};
      res.end=()=>{res.writableEnded=true;res.emit("close");};
      return {req,res,frames};
    }
    const streamA=testStream(),streamB=testStream(),stranger=testStream();
    await hub.open({subject:a.subject,conversationId,req:streamA.req,res:streamA.res,
      authorize:()=>service.authorizeEvents(a.subject,conversationId)});
    await hub.open({subject:b.subject,conversationId,req:streamB.req,res:streamB.res,
      authorize:()=>service.authorizeEvents(b.subject,conversationId)});
    await assert.rejects(
      hub.open({subject:c.subject,conversationId,req:stranger.req,res:stranger.res,
        authorize:()=>service.authorizeEvents(c.subject,conversationId)}),
      error=>error instanceof ApiError&&error.status===404);
    assert.equal(hub.size,2);

    // The first outbox publish fails: event remains available after retry delay.
    const observed = [];
    const failing=createOutboxDispatcher(pool,async payload => {
      observed.push(payload.id);
      throw new Error("simulated transport unavailable");
    });
    const failedAttempt=await failing.drainOnce(10);
    assert.equal(failedAttempt.failed,3);
    const notYet=await pool.query(
      "SELECT count(*)::int AS total FROM bridge_event_outbox WHERE published_at IS NOT NULL");
    assert.equal(notYet.rows[0].total,0);
    // A test-only clock adjustment simulates the retry delay without slowing CI.
    await pool.query("UPDATE bridge_event_outbox SET available_at=now()-interval '1 second'");
    const delivered=[];
    const success=createOutboxDispatcher(pool,async payload => {
      delivered.push(payload);
      await hub.publish(payload);
    });
    const succeeded=await success.drainOnce(10);
    assert.equal(succeeded.published,3);
    assert.equal(succeeded.failed,0);
    assert.equal(new Set(delivered.map(x=>x.payload.messageId)).size,3);
    assert.ok(delivered.every(x=>!Object.hasOwn(x.payload,"body")));
    for(const sub of [streamA,streamB]){
      assert.equal(sub.frames.filter(x=>x.includes("event: message-available")).length,3);
      assert.ok(sub.frames.every(x=>!x.includes("Hello there")));
    }
    assert.equal(stranger.frames.length,0);
    const finished=await pool.query(
      "SELECT count(*)::int AS total FROM bridge_event_outbox WHERE published_at IS NOT NULL");
    assert.equal(finished.rows[0].total,3);
    assert.deepEqual(await success.drainOnce(10),{claimed:0,published:0,failed:0});

    // A connection may be saved only while the random chat is still open.
    assert.equal((await service.castVote(a.subject,conversationId,"accept")).status,"pending");
    assert.equal((await service.connections(a.subject)).length,0);
    const connected=await service.castVote(b.subject,conversationId,"accept");
    assert.equal(connected.status,"connected");
    assert.ok(connected.connectionId);
    assert.equal((await service.connections(a.subject)).length,1);
    assert.equal((await service.connections(b.subject)).length,1);
    assert.equal((await service.connections(c.subject)).length,0);
    assert.equal((await service.conversationPeer(a.subject,conversationId)).conversationKind,"connection");
    assert.equal((await service.castVote(a.subject,conversationId,"accept")).status,"connected");
    await assert.rejects(service.closeConversation(a.subject,conversationId),
      e=>e instanceof ApiError&&e.status===409);
    const dm=await service.sendMessage(a.subject,conversationId,{
      clientMessageId:randomUUID(),body:"Reconnected"
    });
    assert.equal(dm.sequenceNumber,4);

    // Reconnect after an offline interval: the DB, not SSE, holds the replay.
    streamA.res.end();
    streamB.res.end();
    assert.equal(hub.size,0);
    const reconnectA=testStream();
    await hub.open({subject:a.subject,conversationId,req:reconnectA.req,res:reconnectA.res,
      authorize:()=>service.authorizeEvents(a.subject,conversationId)});
    assert.ok(reconnectA.frames.some(x=>x.includes("event: ready")));
    const missed=await service.messages(a.subject,conversationId,3);
    assert.deepEqual(missed.map(x=>x.sequenceNumber),[4]);

    // A closed random room cannot be revived by late mutual votes.
    const waiting=await service.enqueue(c.subject,{topic:null,idempotencyKey:randomUUID()});
    assert.equal(waiting.state,"waiting");
    const secondMatch=await service.enqueue(a.subject,{topic:null,idempotencyKey:randomUUID()});
    assert.equal(secondMatch.state,"connected");
    const closedRoom=secondMatch.conversationId;
    await service.closeConversation(a.subject,closedRoom);
    assert.equal((await service.bootstrap(a.subject)).activeConversationId,null);
    assert.equal((await service.bootstrap(c.subject)).activeConversationId,null);
    for(const who of [a.subject,c.subject]){
      await assert.rejects(service.castVote(who,closedRoom,"accept"),
        e=>e instanceof ApiError&&e.status===409&&e.code==="conversation_closed");
      await assert.rejects(service.messages(who,closedRoom,0),
        e=>e instanceof ApiError&&e.status===403);
    }
    assert.equal((await service.connections(c.subject)).length,0);

    await service.block(a.subject,b.id);
    // Any queued stale delivery after a block is refused for both participants.
    assert.equal(await hub.publish({
      type:"conversation.message.accepted",conversationId,
      payload:{messageId:dm.id,sequenceNumber:dm.sequenceNumber}
    }),0);
    assert.equal(hub.size,0);
    hub.closeAll();
    await assert.rejects(service.sendMessage(b.subject,conversationId,{
      clientMessageId:randomUUID(),body:"should be blocked"
    }),e=>e instanceof ApiError&&e.status===403);
    assert.equal((await service.connections(a.subject)).length,0);
    assert.equal((await service.connections(b.subject)).length,0);
    // Blocking survives closure of the previously connected room.
    const blockedSearch=await service.enqueue(b.subject,{topic:null,idempotencyKey:randomUUID()});
    assert.equal(blockedSearch.state,"waiting");
    const newSearch=await service.enqueue(a.subject,{topic:null,idempotencyKey:randomUUID()});
    assert.equal(newSearch.state,"waiting");
    const theirStatus=await service.queueStatus(b.subject,blockedSearch.requestId);
    assert.equal(theirStatus.state,"waiting");
    const report=await service.report(a.subject,{
      reportedAccountId:b.id,conversationId,category:"spam",details:"Synthetic integration test"
    });
    assert.equal(report.state,"queued");
  } finally {
    // CI uses a disposable test DB; tests insert only synthetic subjects and data.
    // Intentionally avoid cascade-deleting reports or evidence in a shared DB.
    await pool.end();
  }
});

test("real PostgreSQL: public-style database role cannot directly read protected tables", {
  skip: !process.env.BRIDGE_TEST_DATABASE_URL
}, async () => {
  const dbUrl = new URL(process.env.BRIDGE_TEST_DATABASE_URL);
  if (dbUrl.pathname !== "/bridge_test" ||
      !["127.0.0.1","localhost","::1"].includes(dbUrl.hostname)) {
    throw new Error("Refusing to run security check outside isolated local bridge_test");
  }
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.BRIDGE_TEST_DATABASE_URL, max: 2 });
  const c=await pool.connect();
  try {
    // Test simulates a non-owner DB role. RLS should suppress rows even with SELECT.
    await c.query("CREATE ROLE bridge_guest_test NOLOGIN");
    await c.query("GRANT USAGE ON SCHEMA public TO bridge_guest_test");
    await c.query("GRANT SELECT ON bridge_messages,bridge_accounts,bridge_event_outbox TO bridge_guest_test");
    await c.query("BEGIN");
    await c.query("SET LOCAL ROLE bridge_guest_test");
    for (const table of ["bridge_messages","bridge_accounts","bridge_event_outbox"]) {
      const rows=await c.query("SELECT * FROM " + table + " LIMIT 10");
      assert.equal(rows.rows.length,0,table+" unexpectedly visible");
    }
    await c.query("ROLLBACK");
  } finally {
    await c.query("RESET ROLE").catch(()=>{});
    c.release();
    await pool.end();
  }
});

test("real PostgreSQL: legacy QA messages preserved while V2-marked room is sealed",{
  skip:!process.env.BRIDGE_TEST_DATABASE_URL
},async()=>{
  const url=new URL(process.env.BRIDGE_TEST_DATABASE_URL);
  if(!["127.0.0.1","localhost","::1"].includes(url.hostname)||
    url.pathname!=="/bridge_test")throw Error("disposable PG16 required");
  const {Pool}=await import("pg");
  const pool=new Pool({connectionString:process.env.BRIDGE_TEST_DATABASE_URL,max:3});
  const a={id:randomUUID(),subject:"v1-firewall-a-"+randomUUID()};
  const b={id:randomUUID(),subject:"v1-firewall-b-"+randomUUID()};
  const legacy=randomUUID(),v2=randomUUID();
  const service=createPostgresService(pool);
  try{
    for(const user of [a,b])
      await pool.query("INSERT INTO bridge_accounts(id,auth_subject,status,age_verified_at,safety_eligible) "+
        "VALUES($1,$2,'active',clock_timestamp(),true)",[user.id,user.subject]);
    for(const [id,policy,role] of [[legacy,null,null],[v2,"bridge-v2","random"]]){
      await pool.query("INSERT INTO bridge_conversations(id,kind,state,policy_version,v2_session_role) "+
        "VALUES($1,'random','open',$2,$3)",[id,policy,role]);
      for(const user of [a,b])await pool.query(
        "INSERT INTO bridge_conversation_participants(conversation_id,account_id) VALUES($1,$2)",
        [id,user.id]);
    }
    const input={clientMessageId:randomUUID(),body:"Synthetic V1 retained"};
    const sent=await service.sendMessage(a.subject,legacy,input);
    assert.equal(sent.body,input.body);
    const before=await pool.query("SELECT next_message_sequence FROM bridge_conversations WHERE id=$1",[v2]);
    await assert.rejects(service.sendMessage(a.subject,v2,{
      clientMessageId:randomUUID(),body:"must not insert"
    }),e=>e.status===404&&e.code==="resource_unavailable");
    await assert.rejects(service.messages(a.subject,v2,0),
      e=>e.status===404&&e.code==="resource_unavailable");
    assert.equal((await pool.query("SELECT next_message_sequence FROM bridge_conversations WHERE id=$1",
      [v2])).rows[0].next_message_sequence,before.rows[0].next_message_sequence);
    assert.equal((await pool.query("SELECT count(*)::int n FROM bridge_messages WHERE conversation_id=$1",
      [v2])).rows[0].n,0);
    assert.equal((await service.messages(b.subject,legacy,0))[0].body,input.body);
    const report=await service.report(a.subject,{reportedAccountId:b.id,conversationId:v2,
      category:"spam",details:"Synthetic V2 case, no history access"});
    assert.equal(report.state,"queued");
  }finally{await pool.end();}
});
