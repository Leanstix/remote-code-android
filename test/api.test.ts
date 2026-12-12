/// <reference types="node" />
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {api,serverOrigin} from '../src/api';
for(const value of ['http://relay.example','http://localhost','https://user:pass@relay.example','https://relay.example/path','https://relay.example?token=abc','https://relay.example#hash','file:///tmp/test','invalid'])test(`API rejects production origin ${value}`,()=>{Object.assign(globalThis,{__DEV__:false});assert.throws(()=>serverOrigin(value));});
for(const host of ['localhost','127.0.0.1','10.0.2.2'])test(`API permits development loopback ${host}`,()=>{Object.assign(globalThis,{__DEV__:true});assert.equal(serverOrigin(`http://${host}:3000/`),`http://${host}:3000`);});
test('API accepts normalized production HTTPS and rejects public development HTTP',()=>{Object.assign(globalThis,{__DEV__:true});assert.equal(serverOrigin('  https://RELAY.example/ '),'https://relay.example');assert.throws(()=>serverOrigin('http://192.168.1.5'));});
test('API sends JSON Unicode POST and bearer only in header',async t=>{let calls=0;t.mock.method(globalThis,'fetch',async(url:any,options:any)=>{calls++;assert.equal(url,'https://relay.example/v1/pairings/approve');assert.equal(options.method,'POST');assert.deepEqual(options.headers,{'content-type':'application/json',authorization:'Bearer token'});assert.deepEqual(JSON.parse(options.body),{code:'café\n二'});return new Response(JSON.stringify({ok:true}));});assert.deepEqual(await api('https://relay.example','/pairings/approve',{code:'café\n二'},'token'),{ok:true});assert.equal(calls,1);});
test('API GET omits body and authorization for anonymous requests',async t=>{t.mock.method(globalThis,'fetch',async(_url:any,options:any)=>{assert.equal(options.method,'GET');assert.equal(options.body,undefined);assert.equal(options.headers.authorization,undefined);return new Response('{}');});await api('https://relay.example','/health');});
test('API accepts empty HTTP 204 without parsing JSON',async t=>{t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:204}));assert.equal(await api('https://relay.example','/auth/logout',{},'token'),undefined);});
for(const status of [401,403,429,500,503])test(`API preserves HTTP ${status} for session recovery`,async t=>{t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({message:'Server reason'}),{status}));await assert.rejects(api('https://relay.example','/me'),error=>(error as any).status===status&&(error as Error).message==='Server reason');});
test('API network failure never retries a possibly applied POST',async t=>{let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw new TypeError('Network failed');});await assert.rejects(api('https://relay.example','/pairings/approve',{code:'A'}),/Could not reach the server/);assert.equal(calls,1);});

const reply=(t:any,response:()=>Response|Promise<Response>)=>t.mock.method(globalThis,'fetch',async()=>response());
for(const [name,body,status,expected] of [
 ['proxy error page','<html>Bad gateway</html>',502,/unavailable \(502\)/],['empty error','',503,/unavailable \(503\)/],
 ['captive portal page','<html>Wi-Fi sign-in</html>',200,/unexpected response/],
] as const)test(`API explains a ${name} instead of a JSON parsing error`,async t=>{
 reply(t,()=>new Response(body,{status}));
 await assert.rejects(api('https://relay.example','/me'),error=>expected.test((error as Error).message)&&(status===200||(error as any).status===status));
});
test('API stops waiting for a server that never answers',async t=>{
 let signal:AbortSignal|undefined;
 t.mock.method(globalThis,'fetch',(_url:any,options:any)=>{signal=options.signal;return new Promise((_resolve,reject)=>signal!.addEventListener('abort',()=>reject(new Error('Aborted'))));});
 await assert.rejects(api('https://relay.example','/me',undefined,'token',20),/Could not reach the server/);
 assert.equal(signal!.aborted,true);
});
test('API clears its timeout after a response',async t=>{
 let signal:AbortSignal|undefined;
 t.mock.method(globalThis,'fetch',async(_url:any,options:any)=>{signal=options.signal;return new Response('{"ok":true}');});
 await api('https://relay.example','/me',undefined,'token',20);await new Promise(resolve=>setTimeout(resolve,50));
 assert.equal(signal!.aborted,false);
});
