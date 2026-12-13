/// <reference types="node" />
import type {TestContext} from 'node:test';
import React from 'react';
import {create,act,type ReactTestRenderer} from 'react-test-renderer';
import {useRelay} from '../../src/useRelay';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
export class Socket {
 static OPEN=1;static all:Socket[]=[];readyState=0;sent:any[]=[];
 onopen?:()=>void;onmessage?:(event:any)=>void;onclose?:(event:any)=>void;onerror?:()=>void;
 // React Native passes these straight to native code, which accepts only strings and,
 // unlike a browser, does not convert a URL object.
 constructor(public url:string){
  if(typeof url!=='string')throw new Error('Expected argument 0 of method "connect" to be a string, but got an object');
  Socket.all.push(this);
 }
 send(raw:string){
  if(typeof raw!=='string')throw new Error('Unsupported data type');
  if(this.readyState===0)throw new Error('INVALID_STATE_ERR');
  this.sent.push(JSON.parse(raw));
 }
 open(){this.readyState=1;this.onopen?.();}
 message(value:object){this.onmessage?.({data:JSON.stringify(value)});}
 close(code=1000){if(code!==1000&&(code<3000||code>4999))throw new Error('Invalid client close code');this.remoteClose(code);}
 remoteClose(code:number){this.readyState=3;this.onclose?.({code});}
}
export const windowSource={id:'source',deviceId:'device-a',deviceName:'Office',name:'Editor',kind:'window' as const,interactive:true};
export const frame={type:'frame',sourceId:'source',frameId:7,width:800,height:600,jpeg:'/9j/2Q=='};
export async function fixture(t:TestContext,ready:object={},apis:('setTimeout'|'setInterval'|'Date')[]=['setTimeout']){
 t.mock.method(console,'error',()=>{});t.mock.timers.enable({apis});
 const previous=(globalThis as any).WebSocket;(globalThis as any).WebSocket=Socket;Socket.all=[];
 let state!:ReturnType<typeof useRelay>;let renderer!:ReactTestRenderer;
 function Harness({token='account-token'}:{token?:string}){state=useRelay('https://relay.example',token);return null;}
 await act(async()=>{renderer=create(React.createElement(Harness,{}));});
 const socket=Socket.all[0];
 await act(async()=>{socket.open();socket.message({type:'ready',protocolVersion:1,inputInterval:0,...ready});socket.message({type:'sources',sources:[windowSource]});});
 const select=async(source=windowSource)=>{
  await act(async()=>{state.select(source);});
  await act(async()=>{socket.message({type:'subscribed',deviceId:source.deviceId,sourceId:source.id});socket.message({...frame,sourceId:source.id});});
 };
 t.after(async()=>{await act(async()=>{renderer.unmount();});(globalThis as any).WebSocket=previous;});
 const selectField = async () => {
  await act(async()=>{state.pointer(.5,.5);});
  await act(async()=>{socket.message({type:'result',requestId:socket.sent.at(-1).requestId,ok:true});});
 };
 return {socket,select,selectField,get state(){return state;},rotate:async()=>{await act(async()=>{renderer.update(React.createElement(Harness,{token:'new-account-token'}));});}};
}
