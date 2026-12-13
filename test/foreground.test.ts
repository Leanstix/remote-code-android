import assert from 'node:assert/strict';
import {test} from 'node:test';
import {act} from 'react-test-renderer';
import {Socket,fixture,windowSource} from './support/relay';
import {changeAppState,appStateHandlers} from './support/react-native';

test('MOBILE-FOREGROUND restores the shared list immediately after sleep without waiting for a dead socket',async t=>{
 const f=await fixture(t);await f.select();
 await act(async()=>{f.state.input('Continue');});
 const old=f.socket;old.close=()=>{};
 await act(async()=>{changeAppState('background');t.mock.timers.tick(60_000);});
 assert.equal(f.state.ready,false);assert.equal(Socket.all.length,1);
 await act(async()=>{changeAppState('active');});
 assert.equal(Socket.all.length,2);
 const next=Socket.all[1];
 const chat={...windowSource,id:'codex',kind:'chat'};
 await act(async()=>{next.open();next.message({type:'ready',protocolVersion:1});next.message({type:'sources',sources:[windowSource,chat]});});
 assert.equal(f.state.status,'Connected');assert.equal(f.state.discovering,false);assert.equal(f.state.sources.length,2);
 assert.deepEqual(next.sent.map(message=>message.type),['auth','subscribe']);
 assert.equal(f.state.undelivered?.text,'Continue');
 await act(async()=>{old.remoteClose(1008);old.message({type:'sources',sources:[]});changeAppState('active');});
 assert.equal(f.state.sources.length,2);assert.equal(Socket.all.length,2);
});

test('MOBILE-FOREGROUND revocation still requires sign-in and removes the app-state listener on unmount',async t=>{
 const before=appStateHandlers.size;
 const f=await fixture(t);
 assert.equal(appStateHandlers.size,before+1);
 await act(async()=>{f.socket.remoteClose(1008);changeAppState('background');changeAppState('active');});
 assert.equal(Socket.all.length,1);assert.match(f.state.status,/Sign in again/);
 t.after(()=>assert.equal(appStateHandlers.size,before));
});

test('MOBILE-FOREGROUND rechecks a previously rejected protocol on returning to the app',async t=>{
 const f=await fixture(t);
 await act(async()=>{f.socket.remoteClose(4002);t.mock.timers.tick(3000);});
 await act(async()=>{Socket.all[1].open();Socket.all[1].remoteClose(4002);});
 assert.match(f.state.status,/protocol error/);
 await act(async()=>{changeAppState('background');changeAppState('active');});
 assert.equal(Socket.all.length,3);
 const next=Socket.all[2];
 await act(async()=>{next.open();next.message({type:'ready',protocolVersion:1});next.message({type:'sources',sources:[windowSource]});});
 assert.equal(f.state.sources.length,1);assert.equal(f.state.status,'Connected');assert.equal(f.state.notice,'');
});
