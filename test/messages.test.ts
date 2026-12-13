/// <reference types="node" />
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readRelayMessage} from '../src/relayMessages';
const source={id:'s',deviceId:'d',name:'Editor',deviceName:'Office',kind:'window',interactive:true};
for(const [name,value] of [
 ['null',null],['array',[]],['boolean',true],['unsupported version',{type:'ready',protocolVersion:2}],
 ['negative input interval',{type:'ready',protocolVersion:1,inputInterval:-1}],['excessive input interval',{type:'ready',protocolVersion:1,inputInterval:60_000}],
 ['unknown message',{type:'run',command:'anything'}],['missing sources',{type:'sources'}],
 ['invalid source entry',{type:'sources',sources:[null]}],['invalid access flag',{type:'sources',sources:[{...source,interactive:'true'}]}],
 ['invalid unlocked flag',{type:'sources',sources:[{...source,keepUnlocked:'true'}]}],
 ['incomplete acknowledgment',{type:'subscribed',sourceId:'s'}],
 ['invalid frame dimensions',{type:'frame',sourceId:'s',frameId:1,width:0,height:1,jpeg:'/9j/2Q=='}],
 ['unsafe frame identifier',{type:'frame',sourceId:'s',frameId:Number.MAX_SAFE_INTEGER+1,width:1,height:1,jpeg:'/9j/2Q=='}],
 ['non-JPEG image',{type:'frame',sourceId:'s',frameId:1,width:1,height:1,jpeg:'<svg>'}],
 ['object in terminal output',{type:'screen',sourceId:'s',text:{message:'unsafe'}}],
 ['oversized terminal output',{type:'screen',sourceId:'s',text:'x'.repeat(65_537)}],
 ['non-boolean result',{type:'result',requestId:'r',ok:'yes'}],['oversized error',{type:'result',requestId:'r',ok:false,error:'x'.repeat(201)}],
] as const)test(`MOBILE-WIRE rejects ${name} before state mutation`,()=>{assert.throws(()=>readRelayMessage(JSON.stringify(value)));});
for(const value of [
 {type:'ready',protocolVersion:1},{type:'ready',protocolVersion:1,heartbeat:true,inputInterval:50},{type:'sources',sources:[source]},{type:'sources',sources:[{...source,keepUnlocked:true}]},
 {type:'subscribed',deviceId:'d',sourceId:'s'},{type:'source.closed'},
 {type:'screen',sourceId:'s',text:''},{type:'screen',sourceId:'s',text:'First\nSecond café 😀'},
 {type:'frame',sourceId:'s',frameId:0,width:4096,height:4096,jpeg:'/9j/2Q=='},
 {type:'result',requestId:'r',ok:true},{type:'result',requestId:'r',ok:false,error:'Focus changed'},
])test(`MOBILE-WIRE accepts supported ${value.type} payload`,()=>{assert.deepEqual(readRelayMessage(JSON.stringify(value)),value);});

test('MOBILE-WIRE accepts aggregated sources from multiple workstations beyond each agent’s 32-source limit',()=>{
 const message={type:'sources',sources:Array.from({length:64},(_,i)=>({...source,id:`source-${i%32}`,deviceId:`device-${Math.floor(i/32)}`}))};
 assert.deepEqual(readRelayMessage(JSON.stringify(message)),message);
});

test('MOBILE-WIRE discovers AI chats, terminals and windows together after account login',()=>{
 const message={type:'sources',sources:['chat','terminal','window'].map(kind=>({...source,id:kind,kind}))};
 assert.deepEqual(readRelayMessage(JSON.stringify(message)),message);
});
