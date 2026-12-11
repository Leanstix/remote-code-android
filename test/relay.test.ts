/// <reference types="node" />
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import React from 'react';
import {create,act,type ReactTestRenderer} from 'react-test-renderer';
import {useRelay,type WindowFrame} from '../src/useRelay';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
class Socket {
 static OPEN=1;static all:Socket[]=[];readyState=0;sent:any[]=[];
 onopen?:()=>void;onmessage?:(event:any)=>void;onclose?:(event:any)=>void;onerror?:()=>void;
 constructor(public url:string){this.url=String(url);Socket.all.push(this);}
 send(raw:string){this.sent.push(JSON.parse(raw));}
 open(){this.readyState=1;this.onopen?.();}
 message(value:object){this.onmessage?.({data:JSON.stringify(value)});}
 close(code=1000){if(code!==1000&&(code<3000||code>4999))throw new Error('Invalid client close code');this.remoteClose(code);}
 remoteClose(code:number){this.readyState=3;this.onclose?.({code});}
}
const windowSource={id:'source',deviceId:'device-a',deviceName:'Office',name:'Editor',kind:'window' as const,interactive:true};
const frame={type:'frame',sourceId:'source',frameId:7,width:800,height:600,jpeg:'/9j/2Q=='};
async function fixture(t:TestContext){
 t.mock.method(console,'error',()=>{});t.mock.timers.enable({apis:['setTimeout']});
 const previous=(globalThis as any).WebSocket;(globalThis as any).WebSocket=Socket;Socket.all=[];
 let state!:ReturnType<typeof useRelay>;let renderer!:ReactTestRenderer;
 function Harness({token='account-token'}:{token?:string}){state=useRelay('https://relay.example',token);return null;}
 await act(async()=>{renderer=create(React.createElement(Harness,{}));});
 const socket=Socket.all[0];
 await act(async()=>{socket.open();socket.message({type:'ready',protocolVersion:1});socket.message({type:'sources',sources:[windowSource]});});
 const select=async(source=windowSource)=>{
  await act(async()=>{state.select(source);});
  await act(async()=>{socket.message({type:'subscribed',deviceId:source.deviceId,sourceId:source.id});socket.message({...frame,sourceId:source.id});});
 };
 t.after(async()=>{await act(async()=>{renderer.unmount();});(globalThis as any).WebSocket=previous;});
 return {socket,select,get state(){return state;},rotate:async()=>{await act(async()=>{renderer.update(React.createElement(Harness,{token:'new-account-token'}));});}};
}

test('MOBILE-AUTH credentials are sent in the first message over WSS',async t=>{
 const f=await fixture(t);assert.equal(f.socket.url,'wss://relay.example/v1/connect');assert.deepEqual(f.socket.sent[0],{type:'auth',role:'client',token:'account-token'});assert.equal(f.state.input('not subscribed'),false);
});

test('MOBILE-PENDING input is atomic and only the matching acknowledgment can release it',async t=>{
 const f=await fixture(t);await f.select();let results:boolean[]=[];
 await act(async()=>{results=[f.state.input('one\ntwo',false),f.state.pressKey('Enter')];});
 assert.deepEqual(results,[true,false]);assert.equal(f.state.pending,true);
 const request=f.socket.sent.at(-1);
 await act(async()=>{f.socket.message({type:'result',requestId:'unknown',ok:true});});assert.equal(f.state.pending,true);
 await act(async()=>{f.socket.message({type:'result',requestId:request.requestId,ok:false,error:'Focus changed'});});
 assert.equal(f.state.pending,false);assert.equal(f.state.notice,'Focus changed');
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

test('MOBILE-PROTOCOL malformed relay data closes safely and does not enter a retry loop',async t=>{
 const f=await fixture(t);await f.select();await act(async()=>{f.socket.onmessage?.({data:'{bad'});t.mock.timers.tick(30_000);});
 assert.equal(f.state.ready,false);assert.equal(f.state.frame,null);assert.match(f.state.status,/protocol error/);assert.equal(Socket.all.length,1);
});

test('MOBILE-GESTURES routes normalized coordinates and preserves the drag start frame',async t=>{
 const f=await fixture(t);await f.select();assert.equal(f.state.pointer(-1,.5),false);
 await act(async()=>{assert.equal(f.state.scroll(.5,.6,-2,3),true);});const scroll=f.socket.sent.at(-1);assert.equal(scroll.frameId,7);
 await act(async()=>{f.socket.message({type:'result',requestId:scroll.requestId,ok:true});f.socket.message({...frame,frameId:9});});
 await act(async()=>{f.state.drag([{x:0,y:0},{x:1,y:1}],400,7);});assert.equal(f.socket.sent.at(-1).frameId,7);
});
