/**
 * B3c-2R3B-2B: real authenticated old HTTP and SSE paths against the
 * disposable PG18 synthetic fixture. Imported by one attested test runner.
 */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {randomUUID} from "node:crypto";
import {createHandler} from "../../../src/http.mjs";
import {createLiveHub} from "../../../src/live.mjs";
import {signedToken,subject} from "../identity/fixtures.mjs";

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function httpFirewallCases(t,{admin,svc,people,rooms,keys}){
  const hub=createLiveHub({heartbeatMs:1000});
  const server=createServer(createHandler(svc,keys.authentication,hub));
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  const auth={Authorization:signedToken(keys,{sub:subject(people.a)})};
  const request=(route,options={})=>fetch(origin+route,{
    ...options,headers:{...auth,...options.headers}
  });
  let stream,reader;
  try{
    await t.test("F03/F05/F06: V1 HTTP messages, peer and SSE deny V2 identities",async()=>{
      for(const room of [rooms.v2Random,rooms.v2Direct]){
        const endpoints=["/messages","/peer","/events"];
        for(const end of endpoints){
          const r=await request("/v1/conversations/"+room+end);
          assert.equal(r.status,404,end);
          assert.equal((await r.json()).error,"resource_unavailable");
        }
        const posted=await request("/v1/conversations/"+room+"/messages",{
          method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":randomUUID()},
          body:JSON.stringify({body:"UNAUTHORIZED_HTTP_WRITE",clientMessageId:randomUUID()})
        });
        assert.equal(posted.status,404);
        assert.equal((await posted.json()).error,"resource_unavailable");
      }
    });
    await t.test("F09/F10/F11: connection list filtered; V2 vote/close fail uniformly",async()=>{
      const connections=await request("/v1/connections");
      assert.equal(connections.status,200);
      const list=await connections.json();
      assert.ok(list.some(x=>x.conversationId===rooms.legacyDirect));
      assert.ok(!list.some(x=>x.conversationId===rooms.v2Direct));
      for(const path of [
        {route:"/connection-vote",method:"PUT",body:{decision:"accept"}},
        {route:"/close",method:"POST",body:null}
      ]){
        const r=await request("/v1/conversations/"+rooms.v2Random+path.route,{
          method:path.method,headers:{"Content-Type":"application/json"},
          ...(path.body?{body:JSON.stringify(path.body)}:{})
        });
        assert.equal(r.status,404);
        assert.equal((await r.json()).error,"resource_unavailable");
      }
    });
    await t.test("F17: safety report case intake stays available without ordinary V2 chat read",async()=>{
      const report=await request("/v1/reports",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({reportedAccountId:people.b,conversationId:rooms.v2Direct,
          category:"spam",details:"synthetic HTTP report"})
      });
      assert.equal(report.status,202);
      assert.equal((await report.json()).state,"queued");
      const forbidden=await request("/v1/conversations/"+rooms.v2Direct+"/messages");
      assert.equal(forbidden.status,404);
    });
    await t.test("F19: guessed and marked room IDs receive same HTTP privacy response",async()=>{
      const a=await request("/v1/conversations/"+randomUUID()+"/messages");
      const b=await request("/v1/conversations/"+rooms.v2Random+"/messages");
      assert.equal(a.status,b.status);
      assert.deepEqual(await a.json(),await b.json());
    });
    await t.test("F23: ordinary V1 client disconnect releases only its own subscription",async()=>{
      const controllers=[new AbortController(),new AbortController()];
      const readers=[];
      const waitForSize=async expected=>{
        const deadline=performance.now()+2000;
        while(hub.size!==expected && performance.now()<deadline)await sleep(20);
        assert.equal(hub.size,expected);
      };
      try{
        for(const controller of controllers){
          const res=await request("/v1/conversations/"+rooms.legacyDirect+"/events",{
            signal:controller.signal
          });
          assert.equal(res.status,200);
          const subscription=res.body.getReader();
          readers.push(subscription);
          const ready=await subscription.read();
          assert.equal(ready.done,false);
          assert.match(new TextDecoder().decode(ready.value),/event: ready/);
        }
        assert.equal(hub.size,2);
        controllers[0].abort();
        await waitForSize(1);
        const delivered=await hub.publish({type:"conversation.message.accepted",
          conversationId:rooms.legacyDirect,payload:{messageId:randomUUID(),sequenceNumber:1}});
        assert.equal(delivered,1,"the connected client must still receive its own hint");
        controllers[1].abort();
        await waitForSize(0);
      }finally{
        for(const controller of controllers)controller.abort();
        await Promise.allSettled(readers.map(subscription=>subscription.cancel()));
      }
    });
    await t.test("F06/F07/F23: already-open V1 SSE closes before any V2 notification hint",async()=>{
      stream=new AbortController();
      const r=await request("/v1/conversations/"+rooms.legacySse+"/events",{
        signal:stream.signal
      });
      assert.equal(r.status,200);
      reader=r.body.getReader();
      const ready=await reader.read();
      assert.match(new TextDecoder().decode(ready.value),/event: ready/);
      assert.equal(hub.size,1);
      await admin.query("UPDATE bridge_conversations "+
        "SET policy_version='bridge-v2',v2_session_role='random' WHERE id=$1",
        [rooms.legacySse]);
      const delivered=await hub.publish({type:"conversation.message.accepted",
        conversationId:rooms.legacySse,payload:{messageId:randomUUID(),sequenceNumber:1}});
      assert.equal(delivered,0);
      const after=await Promise.race([
        reader.read().then(x=>new TextDecoder().decode(x.value||new Uint8Array())),
        sleep(1500).then(()=>{throw Error("SSE not closed after revocation");})
      ]);
      assert.doesNotMatch(after,/message-available/);
      assert.equal(hub.size,0);
      stream.abort();
      await sleep(30);
      assert.equal(hub.size,0);
    });
  }finally{
    if(stream)stream.abort();
    try{await reader?.cancel();}catch{}
    hub.closeAll();
    await new Promise(resolve=>server.close(resolve));
  }
}
