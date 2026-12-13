/// <reference types="node" />
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {act} from 'react-test-renderer';
import {Socket,fixture,frame,windowSource} from './support/relay';
import type {WindowFrame} from '../src/useRelay';

test('MOBILE-AUTH credentials are sent in the first message over WSS',async t=>{
 const f=await fixture(t);assert.equal(f.socket.url,'wss://relay.example/v1/connect');assert.deepEqual(f.socket.sent[0],{type:'auth',role:'client',token:'account-token'});assert.equal(f.state.input('not subscribed'),false);
});

test('MOBILE-PENDING input is atomic and only the matching acknowledgment can release it',async t=>{
 const f=await fixture(t);await f.select();let results:boolean[]=[];
 await act(async()=>{results=[f.state.input('one\ntwo',false),f.state.input('again'),f.state.pressKey('Enter')];});
 // A second message is refused; a key waits behind the first and is dropped if that fails.
 assert.deepEqual(results,[true,false,true]);assert.equal(f.state.pending,true);
 const request=f.socket.sent.at(-1),count=f.socket.sent.length;assert.equal(request.type,'input');
 await act(async()=>{f.socket.message({type:'result',requestId:'unknown',ok:true});});assert.equal(f.state.pending,true);
 await act(async()=>{f.socket.message({type:'result',requestId:request.requestId,ok:false,error:'Focus changed'});});
 assert.equal(f.state.pending,false);assert.equal(f.state.notice,'Focus changed');assert.equal(f.state.failed,true);assert.equal(f.socket.sent.length,count);
});

test('MOBILE-SUBSCRIBE stale acknowledgments and images cannot activate a different device',async t=>{
 const f=await fixture(t);await f.select();const other={...windowSource,deviceId:'device-b'};
 await act(async()=>{f.state.select(other);f.socket.message({type:'subscribed',deviceId:'device-a',sourceId:'source'});f.socket.message(frame);});
 assert.equal(f.state.ready,false);assert.equal(f.state.frame,null);assert.equal(f.state.pointer(.5,.5),false);
 await act(async()=>{f.socket.message({type:'subscribed',deviceId:'device-b',sourceId:'source'});f.socket.message({...frame,frameId:8});});assert.equal(f.state.ready,true);assert.equal((f.state.frame as WindowFrame|null)?.frameId,8);
});

test('MOBILE-ACCESS read-only sources never send input',async t=>{
 const f=await fixture(t);await f.select({...windowSource,interactive:false});
 assert.equal(f.state.input('blocked'),false);assert.equal(f.state.pressKey('Enter'),false);assert.equal(f.state.pointer(.5,.5),false);
 assert.equal(f.socket.sent.some(m=>['input','key','pointer'].includes(m.type)),false);
});

test('MOBILE-CLOSE source closure clears media and blocks further commands',async t=>{
 const f=await fixture(t);await f.select();await act(async()=>{f.socket.message({type:'source.closed'});});
 assert.equal(f.state.frame,null);assert.equal(f.state.ready,false);assert.equal(f.state.pressKey('Enter'),false);
});

test('MOBILE-RECONNECT resubscribes without replaying pending input',async t=>{
 const f=await fixture(t);await f.select();await act(async()=>{f.state.pressKey('Enter');f.socket.remoteClose(1011);});
 assert.equal(f.state.pending,false);assert.equal(f.state.frame,null);
 await act(async()=>{t.mock.timers.tick(3000);});assert.equal(Socket.all.length,2);
 const replacement=Socket.all[1];await act(async()=>{replacement.open();replacement.message({type:'ready',protocolVersion:1});replacement.message({type:'sources',sources:[windowSource]});});
 assert.ok(replacement.sent.some(m=>m.type==='subscribe'));assert.equal(replacement.sent.some(m=>m.type==='key'),false);
});

test('MOBILE-REVOKE policy closure requires sign-in instead of retrying',async t=>{
 const f=await fixture(t);await act(async()=>{f.socket.remoteClose(1008);t.mock.timers.tick(30_000);});assert.equal(Socket.all.length,1);assert.match(f.state.status,/Sign in again/);
});

test('MOBILE-ACCOUNT token rotation clears prior account state and ignores old socket callbacks',async t=>{
 const f=await fixture(t);await f.select();await f.rotate();assert.equal(f.state.selected,null);assert.equal(f.state.ready,false);
 await act(async()=>{f.socket.message({type:'sources',sources:[windowSource]});f.socket.message(frame);f.socket.onclose?.({code:1008});});
 assert.equal(f.state.sources.length,0);assert.equal(f.state.frame,null);assert.equal(f.state.status,'Connecting…');
});

test('MOBILE-PROTOCOL retries a rejected stream once and stops repeated malformed messages safely',async t=>{
 const f=await fixture(t);await f.select();await act(async()=>{f.socket.onmessage?.({data:'{bad'});});
 assert.equal(f.state.ready,false);assert.equal(f.state.frame,null);
 await act(async()=>{t.mock.timers.tick(3000);});
 const next=Socket.all[1];
 await act(async()=>{next.open();next.onmessage?.({data:'{bad'});t.mock.timers.tick(30_000);});
 assert.match(f.state.status,/protocol error/);assert.equal(Socket.all.length,2);
});

test('MOBILE-PROTOCOL automatically recovers from a transient invalid stream without replaying the prompt',async t=>{
 const f=await fixture(t);await f.select();
 await act(async()=>{f.state.input('Continue my task');f.socket.onmessage?.({data:'{bad'});});
 await act(async()=>{t.mock.timers.tick(3000);});
 const next=Socket.all[1];
 await act(async()=>{next.open();next.message({type:'ready',protocolVersion:1});next.message({type:'sources',sources:[windowSource]});});
 assert.equal(f.state.status,'Connected');assert.equal(f.state.sources.length,1);
 assert.equal(f.state.undelivered?.text,'Continue my task');
 assert.deepEqual(next.sent.map(message=>message.type),['auth','subscribe']);
});

test('MOBILE-GESTURES routes normalized coordinates and preserves the drag start frame',async t=>{
 const f=await fixture(t);await f.select();assert.equal(f.state.pointer(-1,.5),false);
 await act(async()=>{assert.equal(f.state.scroll(.5,.6,-2,3),true);});const scroll=f.socket.sent.at(-1);assert.equal(scroll.frameId,7);
 await act(async()=>{f.socket.message({type:'result',requestId:scroll.requestId,ok:true});f.socket.message({...frame,frameId:9});});
 await act(async()=>{f.state.drag([{x:0,y:0},{x:1,y:1}],400,7);});assert.equal(f.socket.sent.at(-1).frameId,7);
});
