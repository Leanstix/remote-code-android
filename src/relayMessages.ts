import type {SharedSource,WindowFrame} from './useRelay';
export type RelayMessage =
 | {type:'ready';protocolVersion:1;heartbeat?:boolean;inputInterval?:number}
 | {type:'pong'}
 | {type:'sources';sources:SharedSource[]}
 | {type:'subscribed';deviceId:string;sourceId:string}
 | ({type:'frame'} & WindowFrame)
 | {type:'screen';sourceId:string;text:string}
 | {type:'source.closed'}
 | {type:'result';requestId:string;ok:boolean;error?:string};
const text=(value:unknown,max:number,min=1):value is string=>typeof value==='string'&&value.length>=min&&value.length<=max;
const integer=(value:unknown,min:number,max:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
const object=(value:unknown)=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
function source(value:unknown){const s=object(value);return !!s&&text(s.id,100)&&text(s.deviceId,100)&&text(s.name,160)&&text(s.deviceName,80)&&(s.kind==='window'||s.kind==='terminal'||s.kind==='chat')&&typeof s.interactive==='boolean'&&(s.keepUnlocked===undefined||typeof s.keepUnlocked==='boolean');}
export function readRelayMessage(raw:string):RelayMessage {
 if(typeof raw!=='string')throw new Error('Relay messages must be text');
 const value:unknown=JSON.parse(raw),m=object(value);
 if(!m)throw new Error('Invalid relay message');
 let valid=false;
 switch(m.type){
  case 'ready':valid=m.protocolVersion===1&&(m.heartbeat===undefined||typeof m.heartbeat==='boolean')&&(m.inputInterval===undefined||integer(m.inputInterval,0,1000));break;
  case 'pong':valid=true;break;
  case 'sources':valid=Array.isArray(m.sources)&&m.sources.every(source);break;
  case 'subscribed':valid=text(m.sourceId,100)&&text(m.deviceId,100);break;
  case 'source.closed':valid=true;break;
  case 'frame':valid=text(m.sourceId,100)&&integer(m.frameId,0,Number.MAX_SAFE_INTEGER)&&integer(m.width,1,4096)&&integer(m.height,1,4096)&&text(m.jpeg,1_000_000)&&/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(m.jpeg);break;
  case 'screen':valid=text(m.sourceId,100)&&text(m.text,65_536,0);break;
  case 'result':valid=text(m.requestId,100)&&typeof m.ok==='boolean'&&(m.error===undefined||text(m.error,200,0));break;
 }
 if(!valid)throw new Error('Invalid or unsupported relay message');
 return value as RelayMessage;
}
